<template>
    <div class="container">
        <div class="header">
            <text class="title">说明与关于</text>
            <text class="back" @click="back">返回</text>
        </div>

        <scroller class="content" show-scrollbar="false" over-scroll="20px" over-fling="20px">
            <text class="profile">关于 x5视频   ·   X5 适配  @zhusun_n    github.com/zhusun-n</text>
            <text class="line">1. 将 MP4 放入 /userdisk/Favorite/Video，或用“选择文件”浏览 /userdisk。</text>
            <text class="line">2. 本地播放使用 X5 Pro 内置 FFmpeg 解码，支持暂停、快进和后退。</text>
            <text class="line">3. 推荐 480×270 或更低分辨率、H.264、15fps、AAC 音频。高分辨率可能卡顿。</text>
            <text class="line">4. 默认使用本地播放器；设置中也可指定已安装的其他播放器 AppID。</text>
        </scroller>
    </div>
</template>

<script>
export default {
    name: 'help',
    methods: {
        back() {
            this.$page.finish();
        }
    }
};
</script>

<style lang="less" scoped>
.container {
    width: 100vw;
    height: 100vh;
    flex-direction: column;
    background-color: #1a1b1f;
    padding: 2vh 3vh 1.5vh 3vh;
}

.header {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 1.5vh;
}

.title {
    color: #e3e3e3;
    font-size: 11vh;
    font-weight: bold;
}

.back {
    color: #c2e7ff;
    font-size: 7vh;
    padding: 1vh 2vh;
    border-radius: 1.2vh;
    background-color: #004a77;
}

.back:active {
    opacity: 0.6;
}

.content {
    flex: 1;
}

.profile {
    font-size: 8vh;
    color: #c2e7ff;
    margin-bottom: 3vh;
}

.line {
    color: #d6d6d6;
    font-size: 6.6vh;
    line-height: 9vh;
    margin-bottom: 1.2vh;
}
</style>
