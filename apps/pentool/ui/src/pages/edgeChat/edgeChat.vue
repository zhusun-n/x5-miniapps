<template>
    <div class="screen">
        <div class="row header">
            <text class="title">{{ title }}</text>
            <text v-if="mode === 'inbox'" class="button" @click="load('contacts')">新私聊</text>
            <text v-if="mode === 'chat'" class="button" @click="earlier">更早</text>
            <text v-if="mode !== 'config'" class="button" @click="load(mode)">{{ history && mode==='chat' ? '最新' : '刷新' }}</text>
            <text v-if="mode !== 'config'" class="button" @click="settings">配置</text>
            <text class="button" @click="back">返回</text>
        </div>
        <div v-if="mode === 'config'" class="body">
            <text class="notice">{{ status || (account ? '已绑定 · '+account : 'EdgeChat · 设备 API Key') }}</text>
            <text class="line">{{ confirm ? '只清除本机登录和草稿，网页上的密钥仍有效。' : '网页设置 → 设备 API Key → 下载 PenTool 配置' }}</text>
            <text class="path">{{ confirm ? '如需撤销密钥，请到 EdgeChat 网页删除。' : '文件路径   /userdisk/Favorite/pentool-edgechat.json' }}</text>
            <div v-if="confirm" class="row">
                <text class="large" @click="confirm=false">取消</text>
                <text class="large remove" @click="configure('clear')">确认解绑</text>
            </div>
            <div v-else class="row">
                <text class="large primary" @click="configure('computer')">电脑导入</text>
                <text class="large" @click="configure('file')">文件导入</text>
                <text class="large remove" @click="configure('clear')">解绑本机</text>
            </div>
        </div>
        <div v-else-if="mode === 'chat'" class="body">
            <scroller class="thread" ref="thread" scroll-direction="vertical" :show-scrollbar="true">
                <text v-if="!messages.length && !busy" class="empty">还没有消息，点下方输入框开始聊天</text>
                <div v-for="m in messages" :key="m.id">
                    <text :class="m.mine ? 'bubble mine' : 'bubble'">{{ m.text }}</text>
                </div>
            </scroller>
            <text v-if="status" class="hint">{{ status }}</text>
            <div class="row">
                <text class="draft" @click="edit">{{ draft || '点击输入 · 拼音 / 扫描 / 语音' }}</text>
                <text :class="draft.trim() && !busy ? 'send primary' : 'send'" @click="send">发送</text>
            </div>
        </div>
        <div v-else class="body">
            <div class="row">
                <text class="search" @click="edit">{{ status || search || '搜索姓名或用户名' }}</text>
                <text v-if="search" class="button" @click="search=''">清空</text>
            </div>
            <scroller class="thread" scroll-direction="vertical" :show-scrollbar="true">
                <text v-if="!shown.length && !busy" class="empty">{{ search ? '没有匹配的联系人' : mode==='inbox' ? '暂无会话，点「新私聊」选择联系人' : '暂无可用联系人' }}</text>
                <div class="person" v-for="item in shown" :key="item.id" @click="enter(item)">
                    <text class="name">{{ item.name }}</text>
                    <text class="account">{{ '@'+item.username }}</text>
                    <text v-if="item.unread" class="badge">{{ item.unread }}</text>
                    <text class="arrow">›</text>
                </div>
            </scroller>
        </div>
    </div>
</template>
<style lang="less" scoped>
@import './edgeChat.less';
</style>
<script>
import chat from './edgeChat';
export default chat;
</script>
