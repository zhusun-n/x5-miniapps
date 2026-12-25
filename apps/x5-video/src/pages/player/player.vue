<template>
    <div class="page">
        <div class="screen">
            <image v-if="frame" class="frame" :src="frame" resize="contain"/>
            <text v-else class="screen-hint">{{ error || '正在解码视频…' }}</text>
        </div>
        <div class="controls">
            <text class="title">{{ title }}</text>
            <text class="time">{{ formatTime(position) }} / {{ duration ? formatTime(duration) : '--:--' }}</text>
            <div class="track"><div class="progress" :style="{width: progressWidth}"></div></div>
            <div class="buttons">
                <text class="button" @click="seek(-10)">-10秒</text>
                <text class="button primary" @click="toggle">{{ finished ? '重播' : paused ? '播放' : '暂停' }}</text>
                <text class="button" @click="seek(10)">+10秒</text>
            </div>
            <text class="message">{{ error || (audioFailed ? '无音轨或音频不可用' : '本地视频 · 10fps') }}</text>
            <text class="back" @click="back">返回</text>
        </div>
    </div>
</template>

<script>
import player from 'videoplay';

export default {
    name: 'player',
    data() {
        return {
            path: '', title: '本地视频', frame: '', position: 0, duration: 0,
            paused: false, finished: false, audioFailed: false, error: '',
            timer: null, hidden: false, started: false
        };
    },
    computed: {
        progressWidth() {
            return (this.duration > 0 ? Math.min(100, Math.max(0, this.position / this.duration * 100)) : 0) + '%';
        }
    },
    mounted() {
        const options = (this.$page && this.$page.options) || {};
        this.path = options.path || '';
        this.title = options.title || '本地视频';
        if (!this.path) {
            this.error = '未选择视频文件';
            return;
        }
        this.start(0);
    },
    beforeDestroy() {
        this.stop();
    },
    methods: {
        start(position) {
            this.stop();
            this.frame = '';
            this.position = position;
            this.error = '';
            this.audioFailed = false;
            this.finished = false;
            this.paused = false;
            try {
                player.start(this.path, position);
                this.started = true;
                this.timer = this.$page.setInterval(() => this.update(), 100);
            } catch (e) {
                this.error = String(e);
                this.finished = true;
            }
        },
        update() {
            try {
                const status = player.status();
                if (status.frame && status.frame !== this.frame) this.frame = status.frame;
                this.position = status.position;
                if (status.duration > 0) this.duration = status.duration;
                this.audioFailed = status.audioFailed;
                if (status.finished) {
                    this.finished = true;
                    this.paused = false;
                    if (status.failed) this.error = '视频解码失败，请尝试低分辨率 MP4';
                    this.clearTimer();
                }
            } catch (e) {
                this.error = String(e);
                this.stop();
            }
        },
        clearTimer() {
            if (this.timer !== null) {
                this.$page.clearInterval(this.timer);
                this.timer = null;
            }
        },
        stop() {
            this.clearTimer();
            if (this.started) player.stop();
            this.started = false;
        },
        toggle() {
            if (this.finished || !this.started) {
                this.start(this.finished ? 0 : this.position);
                return;
            }
            this.paused = !this.paused;
            player.pause(this.paused);
        },
        seek(delta) {
            if (!this.path) return;
            const end = this.duration > 0 ? Math.max(0, this.duration - 0.1) : Infinity;
            this.start(Math.min(end, Math.max(0, this.position + delta)));
        },
        formatTime(value) {
            const sec = Math.max(0, Math.floor(value || 0));
            return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
        },
        onHide() {
            this.hidden = this.started && !this.finished;
            this.stop();
        },
        onShow() {
            if (this.hidden && this.path) {
                this.hidden = false;
                this.start(this.position);
            }
        },
        onUnload() {
            this.stop();
        },
        back() {
            this.stop();
            this.$page.finish();
        }
    }
};
</script>

<style lang="less" scoped>
.page { width: 100vw; height: 100vh; flex-direction: row; align-items: center; background-color: #111216; padding: 2vh; }
.screen { width: 50vw; height: 90vh; background-color: #000000; align-items: center; justify-content: center; }
.frame { width: 50vw; height: 90vh; }
.screen-hint { font-size: 6vh; color: #d6d6d6; text-align: center; }
.controls { flex: 1; height: 90vh; padding: 1vh 3vh; justify-content: space-between; }
.title { color: #eeeeee; font-size: 7vh; lines: 1; text-overflow: ellipsis; }
.time { color: #c2e7ff; font-size: 6vh; }
.track { height: 2vh; background-color: #3c4146; border-radius: 1vh; }
.progress { height: 2vh; background-color: #00d58b; border-radius: 1vh; }
.buttons { flex-direction: row; justify-content: space-between; }
.button { background-color: #333840; color: #ffffff; font-size: 6vh; text-align: center; padding: 3vh 2.8vh; border-radius: 2vh; }
.primary { background-color: #005c89; color: #ffffff; }
.message { color: #babec6; font-size: 5vh; }
.back { background-color: #004a77; color: #c2e7ff; padding: 2.5vh; text-align: center; font-size: 6vh; border-radius: 2vh; }
</style>
