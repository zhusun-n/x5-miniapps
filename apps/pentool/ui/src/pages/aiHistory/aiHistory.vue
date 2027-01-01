<!--
    Copyright (C) 2025 Langning Chen

    This file is part of miniapp.

    miniapp is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    miniapp is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with miniapp.  If not, see <https://www.gnu.org/licenses/>.
-->

<template>
    <div>
        <div class="container">
            <div v-if="pendingId" class="section">
                <text class="section-title">确认永久删除此对话和全部分支？</text>
                <text class="item-text">{{ pendingTitle }}</text>
                <div class="item">
                    <text class="page-action" @click="pendingId = ''">取消</text>
                    <text class="btn btn-danger" @click="confirmDelete">永久删除</text>
                </div>
            </div>
            <div v-else>
                <div class="item">
                    <text class="item-text">会话 · {{ conversationList.length }}</text>
                    <text class="item-input" @click="editSearchKeyword">{{ searchKeyword || '搜索标题' }}</text>
                    <text v-if="searchKeyword" @click="clearSearch" class="btn btn-info">清除</text>
                    <text class="page-action" @click="openChat('')">新建</text>
                    <text class="page-action" @click="$page.finish()">返回</text>
                </div>
                <scroller class="history-list" scroll-direction="vertical" :show-scrollbar="true">
                <div v-for="conversation in filteredConversations" :key="conversation.id" class="conversation-card">
                    <div class="conversation-main" @click="openChat(conversation.id)">
                        <text class="conversation-title">{{ conversation.title }}</text>
                        <text v-if="conversation.id === currentConversationId" class="current-indicator">当前</text>
                        <text class="conversation-time">{{ formatTime(conversation.updatedAt) }}</text>
                    </div>

                    <div class="conversation-actions">
                        <text @click="editConversationTitle(conversation.id, conversation.title)"
                            class="btn btn-warning">编辑</text>
                        <text @click="askDelete(conversation.id, conversation.title)" class="btn btn-danger">删除</text>
                    </div>
                </div>

                <div v-if="filteredConversations.length == 0" class="empty-section">
                    <text class="empty-title">没有找到匹配的对话</text>
                </div>
                </scroller>
            </div>
        </div>
        <Loading />
        <ToastMessage />
    </div>
</template>

<style lang="less" scoped>
@import url('aiHistory.less');
</style>

<script>
import aiHistory from './aiHistory';
import Loading from '../../components/Loading.vue';
import ToastMessage from '../../components/ToastMessage.vue';
export default {
    ...aiHistory,
    components: {
        Loading,
        ToastMessage,
    }
};
</script>
