<template>
    <div class="update">
        <div class="row">
            <text class="title">PenTool 更新</text>
            <text class="source">GitHub · zhusun-n/x5-miniapps</text>
            <text class="back" @click="back">{{ phase === 'done' ? '退出应用' : '返回' }}</text>
        </div>
        <div class="versions">
            <text class="number">当前版本    {{ current }}</text>
            <text class="number">最新版本    {{ latest }}</text>
        </div>
        <text class="message">{{ message }}</text>
        <div class="row">
            <text :class="busy || phase === 'done' ? 'button muted' : 'button'" @click="check">{{ phase === 'checking' ? '检查中…' : '检查更新' }}</text>
            <text :class="available && !busy && phase !== 'done' ? 'button primary' : 'button muted'"
                @click="install">{{ phase === 'downloading' ? '下载校验中…' : phase === 'installing' ? '正在安装…' : phase === 'done' ? '已安装' : '下载并安装' }}</text>
        </div>
    </div>
</template>

<style lang="less" scoped>
@import url('update.less');
</style>
<script>
import update from './update';
export default update;
</script>
