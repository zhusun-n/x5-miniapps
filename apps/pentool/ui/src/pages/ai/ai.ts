// Copyright (C) 2025 Langning Chen
// 
// This file is part of miniapp.
// 
// miniapp is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
// 
// miniapp is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
// 
// You should have received a copy of the GNU General Public License
// along with miniapp.  If not, see <https://www.gnu.org/licenses/>.

import { listen, voiceState } from '../../utils/voiceInput';
import { createDictation } from '../../utils/dictation';
import { defineComponent } from 'vue';
import { AI } from 'langningchen';
import { ROLE, ConversationNode, STOP_REASON } from '../../@types/langningchen';
import { showError } from '../../components/ToastMessage';
import { openSoftKeyboard } from '../../utils/softKeyboardUtils';

export type aiOptions = {};

const ai = defineComponent({
    data() {
        return {
            voice: voiceState(), listener: null as ReturnType<typeof listen> | null,
            dictation: null as ReturnType<typeof createDictation> | null,
            $page: {} as FalconPage<aiOptions>,
            aiInitialized: false,
            currentInput: '',
            streamingContent: '',
            isStreaming: false,
            messages: [] as ConversationNode[],

            currentConversationId: '',
            report: {} as any,
            model: '', balance: '', hasKey: false, startTime: 0, liveSpeed: '',
            waiting: false, balanceRequest: 0,
        };
    },

    created() {
        this.$page.on("show", this.onPageShow);
    },
    destroyed() {
        this.cancelVoice();
        this.dictation?.dispose();
        this.$page.off("show", this.onPageShow);
    },

    mounted() {
        try {
            AI.initialize();
            this.aiInitialized = true;
            this.refreshMessages();
            AI.on('ai_stream', (data: string) => {
                this.streamingContent += data;
                const n = this.streamingContent.length;
                const ascii = (this.streamingContent.match(/[\x00-\x7f]/g) || []).length;
                const count = Math.ceil(n - ascii * 0.75);
                const seconds = Math.max(0.1, (Date.now() - this.startTime) / 1000);
                this.liveSpeed = '约 ' + count + ' tokens · ' + (count / seconds).toFixed(1) + ' t/s';
                this.$forceUpdate();
            });
            this.$page.on('aiSettingsChanged', this.reloadSettings);
            this.$page.on('conversationChanged', this.reloadSettings);
            this.refreshBalance();
        } catch (e) {
            showError(e as string || 'AI 初始化失败');
        }
    },

    computed: {
        usageLabel(): string {
            const r = this.report;
            if (this.isStreaming) return this.liveSpeed || '正在处理…';
            if (r.output === undefined) return this.model || '请选择模型';
            return (r.estimated ? '约 ' : '') + '入 ' + r.input + ' 出 ' + r.output +
                ' 辅 ' + r.extra + ' · ' + Number(r.speed).toFixed(1) + ' t/s · 累计 ' +
                (r.approx ? '≈' : '') + r.total + (r.compression ? ' · ' + r.compression : '');
        },
        displayMessages(): ConversationNode[] {
            const messages = this.messages.filter(msg => msg.role !== ROLE.ROLE_SYSTEM);

            if (this.isStreaming && this.streamingContent) {
                const lastMessage = messages[messages.length - 1];
                if (lastMessage && lastMessage.role === ROLE.ROLE_ASSISTANT) {
                    lastMessage.content = this.streamingContent;
                }
                else if (lastMessage) {
                    const tempId = `streaming_${Date.now()}`;

                    const streamingMessage: ConversationNode = {
                        role: ROLE.ROLE_ASSISTANT,
                        content: this.streamingContent,
                        timestamp: new Date().toISOString(),
                        id: tempId,
                        parentId: '',
                        childIds: [],
                        stopReason: STOP_REASON.STOP_REASON_NONE
                    };
                    messages.push(streamingMessage);
                }
            }
            return messages;
        },
        canSendMessage(): boolean {
            return this.aiInitialized && !this.isStreaming && this.currentInput.trim().length > 0;
        }
    },

    methods: {
        onHide() { this.cancelVoice(); },
        cancelVoice() {
            this.listener?.cancel();
            this.listener = null;
            this.voice.phase = 'idle';
        },
        toggleVoice() { this.listener?.toggle(); },
        endVoice() { this.listener?.end(); },
        dictate() {
            if (this.voice.phase !== 'idle' && this.voice.phase !== 'error') return;
            if (this.isStreaming || this.waiting) return;
            const session = this.currentConversationId;
            const insert = (text: string) => {
                if (session === this.currentConversationId && !this.isStreaming) this.currentInput += text;
            };
            try { this.listener = listen(this.voice, insert); }
            catch { this.voice.phase = 'error'; }
        },
        reloadSettings() {
            if (this.isStreaming) return;
            AI.initialize();
            this.refreshMessages();
            this.refreshBalance();
        },
        async refreshBalance() {
            const seq = ++this.balanceRequest;
            const settings = AI.getSettings();
            this.hasKey = settings.hasApiKey;
            this.model = settings.modelName;
            this.balance = this.hasKey ? '查余额…' : '配置密钥';
            if (!this.hasKey) return;
            try {
                const value = await AI.getUserBalance();
                if (seq === this.balanceRequest) this.balance = value;
            } catch { if (seq === this.balanceRequest) this.balance = '余额不可用'; }
        },
        async newChat() {
            if (this.isStreaming || this.waiting) return;
            this.waiting = true;
            try {
                await AI.createConversation('新对话');
                this.refreshMessages();
            } catch { showError('新建失败'); }
            finally { this.waiting = false; }
        },
        onPageShow() {
            this.refreshMessages();
        },


        refreshMessages() {
            try {
                this.report = JSON.parse(AI.sessionInfo());
                const id = AI.getCurrentConversationId();
                if (id !== this.currentConversationId) {
                    this.currentConversationId = id;
                    this.currentInput = '';
                }
                this.messages = AI.getCurrentPath().map((node: ConversationNode) => ({ ...node, childIds: [...node.childIds] }));
            } catch (e) {
                showError(e as string || '获取消息失败');
            }
        },
        getMessage(messageId: string): ConversationNode | undefined { return this.messages.find(m => m.id === messageId); },

        async sendMessage(userMessage: string) {
            if (!this.aiInitialized || this.isStreaming || !userMessage?.trim()) return;
            if (!this.hasKey || !this.model) {
                showError('请先在「设置」中配置密钥并选择模型');
                return;
            }
            userMessage = userMessage.trim();

            if (this.waiting) return;
            this.waiting = true;
            try {
                await AI.addUserMessage(userMessage);
                this.currentInput = '';
                this.refreshMessages();
                await this.generateResponse();
            } catch { showError('无法添加消息'); }
            finally { this.waiting = false; }
        },

        async generateResponse() {
            if (this.isStreaming || !this.hasKey || !this.model) return;
            this.startTime = Date.now();
            this.liveSpeed = '';
            this.streamingContent = '';
            this.isStreaming = true;
            try {
                await AI.generateResponse();
            } catch {
                showError('请求失败，可检查连接、模型、密钥后重试');
            } finally {
                this.isStreaming = false;
                this.streamingContent = '';
                this.refreshMessages();
                this.refreshBalance();
            }
        },

        stopGeneration() {
            if (this.isStreaming) AI.stopGeneration();
        },

        systemKeyboard() {
            this.cancelVoice();
            if (this.isStreaming || this.waiting) return;
            const session = this.currentConversationId;
            const failed = () => showError('系统输入法不可用，请使用拼音或扫描');
            try {
                if (!this.dictation) this.dictation = createDictation();
                this.dictation.open(text => {
                    if (session === this.currentConversationId && !this.isStreaming) this.currentInput += text;
                }, failed);
            } catch { failed(); }
        },
        loadSoftKeyboard() {
            if (this.isStreaming) return;
            openSoftKeyboard(
                () => this.currentInput,
                (value) => { this.currentInput = value; this.$forceUpdate(); }, undefined, true
            );
        },

        openSettings() {
            if (this.isStreaming) return;
            $falcon.navTo('aiSettings', {});
        },

        openHistory() {
            if (this.isStreaming) return;
            $falcon.navTo('aiHistory', {});
        },


        async regenerateMessage(messageId: string) {
            if (this.isStreaming) return;
            try {
                AI.switchToNode(this.getMessage(messageId)!.parentId);
                this.generateResponse();
            } catch (e) {
                showError(e as string || '切换消息失败');
            }
        },

        switchVariant(messageId: string, direction: number) {
            if (this.isStreaming) return;
            const message = this.getMessage(messageId);
            if (!message) return;
            const parentMessage = this.getMessage(message.parentId);
            if (!parentMessage) return;
            const currentIndex = parentMessage.childIds.indexOf(messageId);
            const newIndex = currentIndex + direction;
            if (newIndex >= 0 && newIndex < parentMessage.childIds.length) {
                try {
                    let newId = parentMessage.childIds[newIndex];
                    while (AI.getChildNodes(newId).length > 0) {
                        newId = AI.getChildNodes(newId)[0];
                    }
                    AI.switchToNode(newId);
                    this.refreshMessages();
                    this.$forceUpdate();
                } catch (e) {
                    showError(e as string || '切换消息失败');
                }
            }
        },

        getCurrentVariantInfo(messageId: string): string {
            return this.getVariantInfo(messageId);
        },

        canGoVariant(messageId: string, direction: number): boolean {
            if (this.isStreaming) return false;
            const message = this.getMessage(messageId);
            if (!message) return false;
            const parentMessage = this.getMessage(message.parentId);
            if (!parentMessage) return false;

            const currentIndex = parentMessage.childIds.indexOf(messageId);
            if (direction < 0) {
                return currentIndex > 0;
            } else {
                return currentIndex < parentMessage.childIds.length - 1;
            }
        },

        editUserMessage(messageId: string) {
            if (this.isStreaming) return;
            const message = this.getMessage(messageId)!;
            openSoftKeyboard(
                () => message.content,
                (newContent) => {
                    if (newContent.trim() !== message.content.trim()) {
                        try {
                            AI.switchToNode(message.parentId);
                            this.sendMessage(newContent);
                        } catch (e) {
                            showError(e as string || '编辑消息失败');
                        }
                    }
                }, undefined, true
            );
        },

        getVariantInfo(messageId: string): string {
            const message = this.getMessage(messageId);
            if (!message) return "";
            const parentMessage = this.getMessage(message.parentId);
            if (!parentMessage) return "1/1";

            const currentIndex = parentMessage.childIds.indexOf(messageId);
            return `${currentIndex + 1}/${parentMessage.childIds.length}`;
        },

        getStopReasonText(stopReason: STOP_REASON): string {
            switch (stopReason) {
                case STOP_REASON.STOP_REASON_LENGTH:
                    return '超出最大长度限制';
                case STOP_REASON.STOP_REASON_ERROR:
                    return '生成时出现错误';
                case STOP_REASON.STOP_REASON_CONTENT_FILTER:
                    return '内容被过滤';
                case STOP_REASON.STOP_REASON_USER_STOPPED:
                    return '用户手动停止';
                case STOP_REASON.STOP_REASON_STOP:
                    return '模型主动停止';
                case STOP_REASON.STOP_REASON_DONE:
                    return '生成完成';
                case STOP_REASON.STOP_REASON_NONE:
                    return '无';
                default:
                    return '未知';
            }
        },
    }
});

export default ai;
