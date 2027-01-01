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
            <div class="bar">
                <text v-for="(label, i) in ['连接', '提示词', '参数', '模型']" :key="label"
                    :class="'tab' + (tab === i ? ' active' : '')" @click="tab = i">{{ label }}</text>
                <text class="status">{{ busy ? '请求中…' : keyStatus }}</text>
                <text class="tab" @click="reset">撤销</text>
                <text class="tab save" @click="saveSettings">{{ mode === 'import' || mode === 'template' ? '确认导入' : '保存启用' }}</text>
                <text class="tab" @click="$page.finish()">返回</text>
            </div>
            <div v-if="tab === 0">
                <div class="bar providers">
                    <text v-for="item in profiles" :key="item.id" :class="'tab provider' + (profile === item.id ? ' active' : '')"
                        @click="selectProfile(item.id)">{{ item.label }}{{ item.id === active ? ' · 当前' : '' }}</text>
                </div>
                <div class="bar">
                    <text class="tab active" @click="preview('computer')">从电脑导入</text>
                    <text class="tab active" @click="preview('file')">从文件导入</text>
                    <text class="tab" @click="editKey">手动换 Key</text>
                    <text class="tab" @click="clearKey">移除 Key</text>
                </div>
                <div class="bar">
                    <text class="label">服务地址</text>
                    <text class="field" @click="edit('baseUrl')">{{ params.baseUrl || '点击填写 HTTPS 地址' }}</text>
                </div>
                <div class="bar">
                    <text class="label">模型名称</text>
                    <text class="field" @click="edit('modelName')">{{ params.modelName || '点击填写模型 ID' }}</text>
                </div>
                <text class="hint">{{ profile === 'siliconflow' ? '模型已锁定 · 聊天、标题和压缩仅用 V3.2，禁止切换或回退。' : mode === 'import' || mode === 'template' ? '请核对地址。保存后删除已读取的源文件，并在有密钥时获取模型。' : '文件路径 /userdisk/Favorite/pentool-ai.json · 有密钥时自动获取模型' }}</text>
            </div>
            <div v-if="tab === 1">
                <div class="bar">
                    <text v-for="preset in presets" :key="preset.name"
                        :class="'tab' + (params.systemPrompt === preset.text ? ' active' : '')"
                        @click="params.systemPrompt = preset.text">{{ preset.name }}</text>
                    <text class="tab" @click="edit('systemPrompt')">自定义</text>
                </div>
                <scroller class="prompt" scroll-direction="vertical" :show-scrollbar="true">
                    <text class="prompt-body" @click="edit('systemPrompt')">{{ params.systemPrompt || '点击编辑系统提示词' }}</text>
                </scroller>
                <text class="hint">保存后从下一次提问开始使用，已有对话也会生效。</text>
            </div>
            <div v-if="tab === 2">
                <div class="bar">
                    <text class="label">温度</text><text class="field" @click="edit('temperature')">{{ params.temperature }}</text>
                    <text class="label">Top P</text><text class="field" @click="edit('topP')">{{ params.topP }}</text>
                    <text class="label">最大长度</text><text class="field" @click="edit('maxTokens')">{{ params.maxTokens }}</text>
                </div>
                <div class="bar">
                    <text class="tab" @click="refresh(false)">查询余额</text>
                    <text class="hint">{{ balance || 'DeepSeek 官方支持余额查询，其他服务请查看控制台。' }}</text>
                </div>
                <text class="hint">首次答复后自动命名。长对话自动压缩，保留笔上原文。</text>
                <text class="hint">标题和摘要使用当前模型，产生的额外 Token 单独统计。</text>
            </div>
            <div v-if="tab === 3 && profile === 'siliconflow'">
                <text class="hint">硅基流动 SiliconFlow 特供 · 模型已锁定</text>
                <text class="tab active">{{ params.modelName }}</text>
                <text class="hint">聊天、标题命名和上下文压缩仅使用此模型。不可用时不会切换模型。</text>
            </div>
            <div v-if="tab === 3 && profile !== 'siliconflow'">
                <div class="bar">
                    <text v-if="profile !== 'default'" :class="'tab' + (!online ? ' active' : '')" @click="online = false">内置</text>
                    <text v-if="availableModels.length" :class="'tab' + (online ? ' active' : '')" @click="online = true">在线</text>
                    <text class="tab" @click="refresh(true)">刷新</text>
                    <text class="field" @click="searchModels">{{ search || '搜索模型' }}</text>
                    <text v-if="search" class="tab" @click="search = ''">清除</text>
                    <text class="field" @click="edit('modelName')">{{ params.modelName || '手动填写 ID' }}</text>
                </div>
                <text class="hint">{{ busy ? '正在刷新…' : modelNotice || (online ? '在线列表' : profile === 'default' ? '请先保存密钥后刷新，或手填 ID' : '内置候选 · 以账号权限为准') }} · {{ filteredModels.length }} 项 · 点选后保存启用</text>
                <scroller class="models" scroll-direction="vertical" :show-scrollbar="true">
                    <text v-for="model in filteredModels" :key="model"
                        :class="'tab' + (params.modelName === model ? ' active' : '')" @click="params.modelName = model">{{ model }}</text>
                </scroller>
            </div>
        </div>
        <ToastMessage />
    </div>
</template>

<style lang="less" scoped>
@import url('aiSettings.less');
</style>
<script>
import aiSettings from './aiSettings';
import ToastMessage from '../../components/ToastMessage.vue';
export default { ...aiSettings, components: { ToastMessage } };
</script>
