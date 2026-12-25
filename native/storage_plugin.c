/* Persistent key/value interface used by Doge Reader and Doge Comic. */
#include "quickjs.h"
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

extern void registerCModuleLoader(const char *, JSModuleDef *(*)(JSContext *, const char *));
enum { path_size = 4096 };

static int storage_root(JSContext *ctx, char *output, size_t size)
{
    JSValue global = JS_GetGlobalObject(ctx);
    JSValue value = JS_GetPropertyStr(ctx, global, "$dataDir");
    const char *data = JS_IsString(value) ? JS_ToCString(ctx, value) : NULL;
    const char prefix[] = "/userdisk/miniapp/data/mini_app/pkg/";
    int ok = data && !strncmp(data, prefix, sizeof(prefix) - 1) &&
             snprintf(output, size, "%s/__kv_files__", data) < (int)size;
    if (data) JS_FreeCString(ctx, data);
    JS_FreeValue(ctx, value);
    JS_FreeValue(ctx, global);
    if (!ok) return 0;
    return mkdir(output, 0700) == 0 || errno == EEXIST;
}

static int key_path(JSContext *ctx, JSValueConst key, char *path, size_t size)
{
    const char *text = JS_ToCString(ctx, key);
    if (!text) return 0;
    char root[path_size] = {0};
    int ok = storage_root(ctx, root, sizeof(root));
    size_t length = strlen(text);
    size_t prefix = strlen(root);
    if (ok && length && prefix + 1 + 2 * length < size && length <= 120) {
        memcpy(path, root, prefix);
        path[prefix++] = '/';
        const char hex[] = "0123456789abcdef";
        for (size_t i = 0; i < length; i++) {
            unsigned char c = (unsigned char)text[i];
            path[prefix++] = hex[c >> 4];
            path[prefix++] = hex[c & 15];
        }
        path[prefix] = 0;
    } else {
        ok = 0;
    }
    JS_FreeCString(ctx, text);
    return ok;
}

static int hex_digit(char c)
{
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

static JSValue get_legacy_value(JSContext *ctx, JSValueConst key)
{
    char root[path_size] = {0};
    if (!storage_root(ctx, root, sizeof(root))) return JS_UNDEFINED;
    char *suffix = strrchr(root, '/');
    if (!suffix) return JS_UNDEFINED;
    *suffix = 0;
    const char *name = JS_ToCString(ctx, key);
    if (!name) return JS_EXCEPTION;
    char path[path_size];
    int n = snprintf(path, sizeof(path), "%s/__kv__/", root);
    const char hex[] = "0123456789ABCDEF";
    for (const unsigned char *it = (const unsigned char *)name; *it && n >= 0 && n < (int)sizeof(path) - 4; it++) {
        unsigned char c = *it;
        if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') ||
            (c >= '0' && c <= '9') || strchr("-_.!~*'()", c)) path[n++] = (char)c;
        else { path[n++] = '%'; path[n++] = hex[c >> 4]; path[n++] = hex[c & 15]; }
    }
    JS_FreeCString(ctx, name);
    if (n < 0 || n >= (int)sizeof(path) - 4) return JS_UNDEFINED;
    path[n] = 0;
    DIR *dir = opendir(path);
    if (!dir) return JS_UNDEFINED;
    struct dirent *entry;
    JSValue result = JS_UNDEFINED;
    while ((entry = readdir(dir))) {
        if (!strcmp(entry->d_name, ".") || !strcmp(entry->d_name, "..")) continue;
        char decoded[256];
        size_t count = 0;
        const char *part = entry->d_name;
        while (*part && count < sizeof(decoded) - 1) {
            if (*part == '%' && part[1] && part[2] && hex_digit(part[1]) >= 0 && hex_digit(part[2]) >= 0) {
                decoded[count++] = (char)(hex_digit(part[1]) * 16 + hex_digit(part[2]));
                part += 3;
            } else decoded[count++] = *part++;
        }
        result = JS_NewStringLen(ctx, decoded, count);
        break;
    }
    closedir(dir);
    return result;
}

static JSValue storage_get(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv)
{
    char path[path_size];
    if (!argc || !key_path(ctx, argv[0], path, sizeof(path))) return JS_ThrowTypeError(ctx, "Invalid storage key");
    FILE *file = fopen(path, "rb");
    if (!file) return get_legacy_value(ctx, argv[0]);
    struct stat info;
    if (fstat(fileno(file), &info) || info.st_size < 0 || info.st_size > 16 * 1024 * 1024) {
        fclose(file);
        return JS_ThrowInternalError(ctx, "Invalid storage value");
    }
    size_t length = (size_t)info.st_size;
    char *bytes = malloc(length + 1);
    if (!bytes) { fclose(file); return JS_ThrowOutOfMemory(ctx); }
    size_t count = fread(bytes, 1, length, file);
    fclose(file);
    JSValue result = count == length ? JS_NewStringLen(ctx, bytes, length) : JS_ThrowInternalError(ctx, "Storage read failed");
    free(bytes);
    return result;
}

static JSValue storage_set(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv)
{
    char path[path_size], temporary[path_size];
    if (argc < 2 || !key_path(ctx, argv[0], path, sizeof(path))) return JS_ThrowTypeError(ctx, "Invalid storage key");
    size_t length;
    const char *bytes = JS_ToCStringLen(ctx, &length, argv[1]);
    if (!bytes) return JS_EXCEPTION;
    if (snprintf(temporary, sizeof(temporary), "%s.XXXXXX", path) >= (int)sizeof(temporary)) {
        JS_FreeCString(ctx, bytes);
        return JS_ThrowInternalError(ctx, "Storage path too long");
    }
    int fd = mkstemp(temporary);
    if (fd < 0) { JS_FreeCString(ctx, bytes); return JS_ThrowInternalError(ctx, "Storage open failed"); }
    size_t count = 0;
    while (count < length) {
        ssize_t written = write(fd, bytes + count, length - count);
        if (written < 0 && errno == EINTR) continue;
        if (written <= 0) break;
        count += (size_t)written;
    }
    JS_FreeCString(ctx, bytes);
    int closed = close(fd);
    if (count != length || closed || rename(temporary, path)) {
        unlink(temporary);
        return JS_ThrowInternalError(ctx, "Storage write failed");
    }
    return JS_NewInt32(ctx, 0);
}

static int storage_init(JSContext *ctx, JSModuleDef *module)
{
    JSValue obj = JS_NewObject(ctx);
    JS_SetPropertyStr(ctx, obj, "getStorage", JS_NewCFunction(ctx, storage_get, "getStorage", 1));
    JS_SetPropertyStr(ctx, obj, "setStorage", JS_NewCFunction(ctx, storage_set, "setStorage", 2));
    return JS_SetModuleExport(ctx, module, "default", obj);
}

static JSModuleDef *storage_loader(JSContext *ctx, const char *name)
{
    JSModuleDef *module = JS_NewCModule(ctx, name, storage_init);
    if (module) JS_AddModuleExport(ctx, module, "default");
    return module;
}

void registerStorageModule(void) { registerCModuleLoader("storage", storage_loader); }
