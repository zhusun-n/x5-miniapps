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
        <div class="chat" style="display: flex; flex-direction: column;">
            <div class="meter">
                <text class="session" @click="openHistory">{{ (report.title || '新对话').slice(0,10) }}</text>
                <text class="usage" @click="openSettings">{{ usageLabel }}</text>
                <text class="quota" @click="hasKey ? refreshBalance() : openSettings()">{{ balance }}</text>
            </div>
            <div style="flex: 1; display: flex; flex-direction: row;">
                <scroller ref="messageScroller" class="messages-scroller" scroll-direction="vertical"
                    :show-scrollbar="true">
                    <text v-if="!displayMessages.length && !hasKey" class="item-text" @click="openSettings">点击这里配置 AI · 可从电脑或文件导入</text>
                    <text v-if="!displayMessages.length && hasKey" class="item-text" @click="openSettings">{{ model ? model + ' · 输入问题开始对话' : '点击选择模型并保存' }}</text>
                    <div v-for="message in displayMessages" :key="message.id">
                        <text :class="'message message-' + message.role">{{ message.content }}</text>
                        <text v-if="![0, 1, 6].includes(message.stopReason)" class="stop-reason-warning">{{
                            getStopReasonText(message.stopReason) }}</text>
                        <div v-if="!isStreaming && (message.role === 0 || message.role === 1)"
                            :class="message.role === 0 ? 'message-actions-user' : 'message-actions'">
                            <text v-if="message.role === 0" @click="editUserMessage(message.id)"
                                :class="'square-btn' + (isStreaming ? ' square-btn-disabled' : '')">编辑</text>
                            <text v-if="message.role === 0 && message.id === messages[messages.length - 1].id" @click="generateResponse" class="square-btn">重试</text>
                            <text v-if="message.role === 1" @click="regenerateMessage(message.id)"
                                :class="'square-btn' + (isStreaming ? ' square-btn-disabled' : '')">重答</text>
                            <text v-if="getVariantInfo(message.id) !== '1/1'" @click="switchVariant(message.id, -1, message.role === 1)"
                                :class="'square-btn' + ((canGoVariant(message.id, -1) && !isStreaming) ? '' : ' square-btn-disabled')">左</text>
                            <text v-if="getVariantInfo(message.id) !== '1/1'" class="action-text">{{ getVariantInfo(message.id) }}</text>
                            <text v-if="getVariantInfo(message.id) !== '1/1'" @click="switchVariant(message.id, 1, message.role === 1)"
                                :class="'square-btn' + ((canGoVariant(message.id, 1) && !isStreaming) ? '' : ' square-btn-disabled')">右</text>
                        </div>
                    </div>
                </scroller>

                <div class="side-buttons">
                    <text class="rail" @click="isStreaming ? stopGeneration() : $page.finish()">{{ isStreaming ? '停止' : '返回' }}</text>
                    <text class="rail" @click="newChat">新对话</text>
                    <text class="rail" @click="openHistory">历史</text>
                    <text class="rail" @click="openSettings">设置</text>
                </div>
            </div>
            <div class="composer">
                <text v-if="!isStreaming" class="voice" @click="dictate">语音输入</text>
                <text class="draft" @click="loadSoftKeyboard">{{ currentInput || '点击输入 · 拼音 / 扫描' }}</text>
                <text v-if="!isStreaming" @click="sendMessage(currentInput)"
                    :class="'send' + (canSendMessage ? ' square-btn-primary' : ' square-btn-disabled')">发送</text>
                <text v-else @click="stopGeneration" class="send square-btn-danger">停止</text>
            </div>
        </div>
        <VoicePanel v-if="voice.phase !== 'idle'" :state="voice" @cancel="cancelVoice"
            @toggle="toggleVoice" @end="endVoice" @keyboard="systemKeyboard" @retry="dictate" />
        <ToastMessage />
    </div>
</template>

<style lang="less" scoped>
@import url('ai.less');
</style>

<script>
import VoicePanel from '../../components/VoicePanel.vue';
import ToastMessage from '../../components/ToastMessage.vue';
import ai from './ai';
export default {
    ...ai,
    components: {
        ToastMessage, VoicePanel
    }
}
</script>
