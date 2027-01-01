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

import { defineComponent } from 'vue';
import { AI } from 'langningchen';
import { showError, showSuccess } from '../../components/ToastMessage';
import { hideLoading, showLoading } from '../../components/Loading';
import { openSoftKeyboard } from '../../utils/softKeyboardUtils';
import { formatTime } from '../../utils/timeUtils';

export type aiHistoryOptions = {};

const aiHistory = defineComponent({
    data() {
        return {
            $page: {} as FalconPage<aiHistoryOptions>,
            conversationList: [] as any[],
            pendingId: '', pendingTitle: '', busy: false,
            currentConversationId: '',

            searchKeyword: '',
        };
    },

    async mounted() {
        try {
            AI.initialize()
            await this.loadConversationList();
        } catch (e) {
            showError(e as string || 'AI 初始化失败');
        }
    },

    computed: {
        filteredConversations(): any[] {
            let filtered = [...this.conversationList];
            if (this.searchKeyword) {
                const keyword = this.searchKeyword.toLowerCase();
                filtered = filtered.filter(conv => conv.title.toLowerCase().includes(keyword));
            }
            filtered.sort((a, b) => {
                return b.updatedAt - a.updatedAt;
            });
            return filtered;
        }
    },

    methods: {
        async loadConversationList() {
            showLoading();
            try {
                this.conversationList = await AI.getConversationList();
                this.currentConversationId = AI.getCurrentConversationId();
            } finally { hideLoading(); }
        },

        async openChat(id: string) {
            if (this.busy) return;
            this.busy = true;
            try {
                if (id) await AI.loadConversation(id);
                else await AI.createConversation('新对话');
                $falcon.trigger('conversationChanged', true);
                this.$page.finish();
            } catch { showError('打开对话失败'); }
            finally { this.busy = false; }
        },

        askDelete(id: string, title: string) {
            if (this.busy) return;
            this.pendingTitle = title;
            this.pendingId = id;
        },
        async confirmDelete() {
            if (!this.pendingId || this.busy) return;
            this.busy = true;
            try {
                await AI.deleteConversation(this.pendingId);
                this.pendingId = '';
                await this.loadConversationList();
                $falcon.trigger('conversationChanged', true);
                showSuccess('已删除对话');
            } catch { showError('删除失败'); }
            finally { this.busy = false; }
        },

        editConversationTitle(conversationId: string, currentTitle: string) {
            openSoftKeyboard(
                () => currentTitle,
                (value) => {
                    const trimmedTitle = value.trim();
                    if (trimmedTitle && trimmedTitle !== currentTitle) {
                        AI.updateConversationTitle(conversationId, trimmedTitle).then(() => {
                            $falcon.trigger('conversationChanged', true);
                            showSuccess('标题修改成功');
                            return this.loadConversationList();
                        }).catch((e) => {
                            showError(e as string || '修改对话标题失败');
                        });
                    }
                },
                (value) => {
                    if (value.trim().length > 40) return '标题最多 40 个字符';
                    if (!value.trim()) { return '标题不能为空'; }
                }
            );
        },

        editSearchKeyword() {
            openSoftKeyboard(
                () => this.searchKeyword,
                (value) => { this.searchKeyword = value; this.$forceUpdate(); }
            );
        },

        clearSearch() {
            this.searchKeyword = '';
            this.$forceUpdate();
        },

        formatTime,
    }
});

export default aiHistory;
