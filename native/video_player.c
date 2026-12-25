/* Local MP4 playback for the ARMv7 X5 Pro. No system player dependency. */
#define _GNU_SOURCE
#include "quickjs.h"
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <math.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

extern void registerCModuleLoader(const char *, JSModuleDef *(*)(JSContext *, const char *));
enum { frame_rate = 10 };
static pid_t video_pid, audio_pid, speaker_pid;
static int video_read_fd = -1, video_eof, decoder_failed;
static unsigned char jpeg_buffer[512 * 1024];
static size_t jpeg_size;
static char session[256];
static unsigned last_frame;
static int finished, paused, failed, audio_failed;
static double offset, duration;

static void terminate_child(pid_t *pid)
{
    if (*pid <= 0) return;
    kill(*pid, SIGKILL);
    while (waitpid(*pid, NULL, 0) < 0 && errno == EINTR) {}
    *pid = 0;
}

static void cleanup_frames(void)
{
    if (!session[0]) return;
    DIR *dir = opendir(session);
    if (dir) {
        struct dirent *entry;
        while ((entry = readdir(dir))) {
            if (entry->d_name[0] == '.') continue;
            char name[512];
            snprintf(name, sizeof(name), "%s/%s", session, entry->d_name);
            unlink(name);
        }
        closedir(dir);
    }
    rmdir(session);
    session[0] = 0;
}

static void stop_playback(void)
{
    terminate_child(&video_pid);
    if (video_read_fd >= 0) close(video_read_fd);
    video_read_fd = -1;
    jpeg_size = 0;
    video_eof = decoder_failed = 0;
    terminate_child(&audio_pid);
    terminate_child(&speaker_pid);
    cleanup_frames();
    last_frame = 0;
    finished = paused = failed = audio_failed = 0;
}

static void protect_child(void)
{
    pid_t parent = getppid();
    prctl(PR_SET_PDEATHSIG, SIGKILL);
    if (getppid() != parent) _exit(127);
}

static void redirect_to(int fd, const char *path)
{
    int file = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0600);
    if (file >= 0) {
        dup2(file, fd);
        close(file);
    }
}

static void close_inherited_descriptors(void)
{
    for (int fd = 3; fd < 1024; fd++) close(fd);
}

static int start_video(const char *path, const char *seek)
{
    int pipefd[2];
    if (pipe(pipefd) < 0) return 0;
    char log[512];
    snprintf(log, sizeof(log), "%s/video.log", session);
    video_pid = fork();
    if (video_pid == 0) {
        protect_child();
        close(pipefd[0]);
        dup2(pipefd[1], STDOUT_FILENO);
        close(pipefd[1]);
        redirect_to(STDERR_FILENO, log);
        close_inherited_descriptors();
        execl("/usr/bin/ffmpeg", "ffmpeg", "-hide_banner", "-nostdin", "-nostats",
              "-ss", seek, "-threads", "1", "-i", path,
              "-map", "0:v:0", "-an", "-sn", "-dn",
              "-vf", "fps=10,scale=400:224:force_original_aspect_ratio=decrease,pad=400:224:(ow-iw)/2:(oh-ih)/2",
              "-threads", "1", "-q:v", "5", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1", (char *)NULL);
        _exit(127);
    }
    close(pipefd[1]);
    if (video_pid < 0) { close(pipefd[0]); return 0; }
    video_read_fd = pipefd[0];
    fcntl(video_read_fd, F_SETFL, O_NONBLOCK);
    return 1;
}

static void start_audio(const char *path, const char *seek)
{
    int pipefd[2];
    if (pipe(pipefd) < 0) { audio_failed = 1; return; }
    char log[512];
    snprintf(log, sizeof(log), "%s/audio.log", session);
    speaker_pid = fork();
    if (speaker_pid == 0) {
        protect_child();
        close(pipefd[1]);
        dup2(pipefd[0], STDIN_FILENO);
        close(pipefd[0]);
        redirect_to(STDERR_FILENO, "/dev/null");
        close_inherited_descriptors();
        execl("/usr/bin/aplay", "aplay", "-q", "-t", "raw", "-f", "S16_LE",
              "-c", "2", "-r", "48000", "-D", "default", (char *)NULL);
        _exit(127);
    }
    if (speaker_pid < 0) {
        close(pipefd[0]); close(pipefd[1]); audio_failed = 1; return;
    }

    audio_pid = fork();
    if (audio_pid == 0) {
        protect_child();
        close(pipefd[0]);
        dup2(pipefd[1], STDOUT_FILENO);
        close(pipefd[1]);
        redirect_to(STDERR_FILENO, log);
        close_inherited_descriptors();
        execl("/usr/bin/ffmpeg", "ffmpeg", "-hide_banner", "-nostdin", "-loglevel", "error",
              "-ss", seek, "-threads", "1", "-i", path, "-map", "0:a:0",
              "-vn", "-sn", "-dn", "-ac", "2", "-ar", "48000",
              "-f", "s16le", "pipe:1", (char *)NULL);
        _exit(127);
    }
    close(pipefd[0]);
    close(pipefd[1]);
    if (audio_pid < 0) {
        terminate_child(&speaker_pid);
        audio_failed = 1;
    }
}

static void poll_duration(void)
{
    if (duration > 0 || !session[0]) return;
    char name[512], line[1024];
    snprintf(name, sizeof(name), "%s/video.log", session);
    FILE *log = fopen(name, "r");
    if (!log) return;
    while (fgets(line, sizeof(line), log)) {
        char *field = strstr(line, "Duration: ");
        int hours, minutes;
        double seconds;
        if (field && sscanf(field + 10, "%d:%d:%lf", &hours, &minutes, &seconds) == 3) {
            duration = hours * 3600.0 + minutes * 60.0 + seconds;
            break;
        }
    }
    fclose(log);
}

static int save_frame(size_t length)
{
    char name[512];
    snprintf(name, sizeof(name), "%s/frame-%08u.jpg", session, last_frame + 1);
    FILE *file = fopen(name, "wb");
    if (!file) return 0;
    size_t written = fwrite(jpeg_buffer, 1, length, file);
    int closed = fclose(file);
    if (written != length || closed != 0) {
        unlink(name);
        return 0;
    }
    last_frame++;
    if (last_frame > 10) {
        snprintf(name, sizeof(name), "%s/frame-%08u.jpg", session, last_frame - 10);
        unlink(name);
    }
    return 1;
}

static void poll_frames(void)
{
    if (!session[0] || paused || finished) return;
    for (;;) {
        for (size_t i = 1; i < jpeg_size; ++i) {
            if (jpeg_buffer[i - 1] == 0xff && jpeg_buffer[i] == 0xd9) {
                size_t length = i + 1;
                if (!save_frame(length)) decoder_failed = 1;
                jpeg_size -= length;
                memmove(jpeg_buffer, jpeg_buffer + length, jpeg_size);
                return;
            }
        }
        if (video_eof || video_read_fd < 0) {
            if (jpeg_size) decoder_failed = 1;
            jpeg_size = 0;
            return;
        }
        if (jpeg_size == sizeof(jpeg_buffer)) {
            decoder_failed = 1;
            terminate_child(&video_pid);
            close(video_read_fd);
            video_read_fd = -1;
            video_eof = 1;
            jpeg_size = 0;
            return;
        }
        ssize_t count = read(video_read_fd, jpeg_buffer + jpeg_size, sizeof(jpeg_buffer) - jpeg_size);
        if (count > 0) {
            jpeg_size += count;
            continue;
        }
        if (count < 0 && (errno == EAGAIN || errno == EINTR)) return;
        if (count < 0) decoder_failed = 1;
        close(video_read_fd);
        video_read_fd = -1;
        video_eof = 1;
    }
}

static int reap(pid_t *pid, int *status)
{
    if (*pid <= 0) return 0;
    pid_t result = waitpid(*pid, status, WNOHANG);
    if (result == *pid || (result < 0 && errno == ECHILD)) {
        *pid = 0;
        return 1;
    }
    return 0;
}

static JSValue player_start(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv)
{
    if (argc < 1) return JS_ThrowTypeError(ctx, "Missing video path");
    const char *path = JS_ToCString(ctx, argv[0]);
    if (!path) return JS_EXCEPTION;
    struct stat info;
    if (strncmp(path, "/userdisk/", 10) || stat(path, &info) || !S_ISREG(info.st_mode)) {
        JS_FreeCString(ctx, path);
        return JS_ThrowTypeError(ctx, "Video file does not exist");
    }
    stop_playback();
    offset = duration = 0;
    if (argc >= 2 && JS_ToFloat64(ctx, &offset, argv[1])) { JS_FreeCString(ctx, path); return JS_EXCEPTION; }
    if (!isfinite(offset) || offset < 0) offset = 0;
    snprintf(session, sizeof(session), "/tmp/x5-video-XXXXXX");
    if (!mkdtemp(session)) {
        session[0] = 0;
        JS_FreeCString(ctx, path);
        return JS_ThrowInternalError(ctx, "Cannot create video cache");
    }
    char seek[32];
    snprintf(seek, sizeof(seek), "%.3f", offset);
    if (!start_video(path, seek)) {
        stop_playback();
        JS_FreeCString(ctx, path);
        return JS_ThrowInternalError(ctx, "Cannot start FFmpeg");
    }
    start_audio(path, seek);
    JS_FreeCString(ctx, path);
    return JS_UNDEFINED;
}

static JSValue player_status(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv)
{
    poll_duration();
    poll_frames();
    int status = 0;
    if (reap(&video_pid, &status) && (!WIFEXITED(status) || WEXITSTATUS(status))) decoder_failed = 1;
    if (video_eof && !jpeg_size && !finished) {
        finished = 1;
        failed = decoder_failed || !last_frame;
        terminate_child(&audio_pid);
        terminate_child(&speaker_pid);
    }
    if (reap(&audio_pid, &status) && (!WIFEXITED(status) || WEXITSTATUS(status))) audio_failed = 1;
    if (reap(&speaker_pid, &status) && (!WIFEXITED(status) || WEXITSTATUS(status))) audio_failed = 1;
    JSValue result = JS_NewObject(ctx);
    if (session[0] && last_frame) {
        char path[512];
        snprintf(path, sizeof(path), "file://%s/frame-%08u.jpg", session, last_frame);
        JS_SetPropertyStr(ctx, result, "frame", JS_NewString(ctx, path));
    }
    JS_SetPropertyStr(ctx, result, "position", JS_NewFloat64(ctx, offset + (last_frame ? (last_frame - 1) / (double)frame_rate : 0)));
    JS_SetPropertyStr(ctx, result, "duration", JS_NewFloat64(ctx, duration));
    JS_SetPropertyStr(ctx, result, "finished", JS_NewBool(ctx, finished));
    JS_SetPropertyStr(ctx, result, "failed", JS_NewBool(ctx, failed));
    JS_SetPropertyStr(ctx, result, "audioFailed", JS_NewBool(ctx, audio_failed));
    return result;
}

static JSValue player_pause(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv)
{
    paused = argc > 0 && JS_ToBool(ctx, argv[0]);
    int sig = paused ? SIGSTOP : SIGCONT;
    if (video_pid > 0) kill(video_pid, sig);
    if (audio_pid > 0) kill(audio_pid, sig);
    if (speaker_pid > 0) kill(speaker_pid, sig);
    return JS_UNDEFINED;
}

static JSValue player_stop(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv)
{
    stop_playback();
    return JS_UNDEFINED;
}

static int video_init(JSContext *ctx, JSModuleDef *module)
{
    JSValue obj = JS_NewObject(ctx);
    JS_SetPropertyStr(ctx, obj, "start", JS_NewCFunction(ctx, player_start, "start", 2));
    JS_SetPropertyStr(ctx, obj, "status", JS_NewCFunction(ctx, player_status, "status", 0));
    JS_SetPropertyStr(ctx, obj, "pause", JS_NewCFunction(ctx, player_pause, "pause", 1));
    JS_SetPropertyStr(ctx, obj, "stop", JS_NewCFunction(ctx, player_stop, "stop", 0));
    return JS_SetModuleExport(ctx, module, "default", obj);
}

static JSModuleDef *video_loader(JSContext *ctx, const char *name)
{
    JSModuleDef *module = JS_NewCModule(ctx, name, video_init);
    if (module) JS_AddModuleExport(ctx, module, "default");
    return module;
}

void registerVideoModule(void) { registerCModuleLoader("videoplay", video_loader); }
