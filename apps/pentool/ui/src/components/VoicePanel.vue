<template>
    <div class="listening">
        <text class="heading">{{ heading }}</text>
        <text class="transcript">{{ state.text.slice(-48) || (state.phase === 'error' ? '请检查网络，或使用有道键盘听写。' : state.phase === 'paused' ? '点「继续」可以接着说。' : state.phase === 'finishing' ? '正在等待识别结果' : '看到「正在听」后，对着笔尾说话') }}</text>
        <text class="note">有道在线识别 · 点结束后填入草稿，不会自动发送</text>
        <div class="actions">
            <text class="button cancel" @click="$emit('cancel')">取消</text>
            <text v-if="state.phase === 'error'" class="button" @click="$emit('keyboard')">有道键盘</text>
            <text v-if="state.phase === 'error'" class="button accept" @click="$emit('retry')">重试</text>
            <text v-if="state.phase !== 'finishing' && state.phase !== 'error'" class="button toggle" @click="$emit('toggle')">{{ state.phase === 'paused' || state.phase === 'pausing' ? '继续' : '暂停' }}</text>
            <text v-if="state.phase !== 'error' && state.phase !== 'finishing'" class="button accept" @click="$emit('end')">结束录音</text>
        </div>
    </div>
</template>
<style lang="less" scoped>
.toggle { background-color: #135f94; }
.listening {
    position: fixed;
    left: 0;
    top: 0;
    width: 800px;
    height: 254px;
    background-color: #0c1723;
    padding: 14px 36px;
    z-index: 1000;
}
.heading { font-size: 24px; color: #87e2ca; height: 40px; }
.transcript { font-size: 23px; line-height: 30px; lines: 2; height: 69px; color: #ffffff; }
.note { font-size: 17px; height: 43px; color: #b2c6d6; }
.actions { flex-direction: row; gap: 12px; }
.button { flex: 1; height: 64px; line-height: 64px; text-align: center; border-radius: 8px; font-size: 23px; color: #ffffff; background-color: #334457; }
.cancel { flex: 0; width: 198px; }
.accept { background-color: #0b7666; }
</style>
<script>
export default {
    props: ['state'],
    computed: {
        heading() {
            const phase = this.state.phase;
            if (phase === 'recording') return '正在听 · 本段还剩 ' + this.state.seconds + ' 秒';
            return {
                opening: '正在连接有道听写…', warming: '麦克风已开启 · 请稍等',
                pausing: '已暂停 · 正在接收尾句…', paused: '已暂停 · 麦克风已关闭',
                resuming: '正在准备下一段…', finishing: '录音已停止 · 正在接收尾句…',
                error: '未收到识别结果'
            }[phase] || '';
        }
    }
};
</script>
