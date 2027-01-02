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
    <div class="container">
        <div class="page-heading">
            <text class="section-title">PenTool</text>
            <text class="page-action" @click="$page.finish()">退出</text>
        </div>
        <div class="menu-row">
            <text class="menu-item" @click="openAi">AI 助手</text>
            <text class="menu-item" @click="openChat">聊天</text>
        </div>
        <div class="menu-row">
            <text class="menu-item" @click="FileManager">文件管理器</text>
            <text class="menu-item" @click="FileEditor">文本编辑器</text>
        </div>
        <div class="menu-row">
            <text class="menu-item" @click="Deviceinfo">设备信息</text>
            <text class="menu-item" @click="Misc">屏幕设置</text>
        </div>
        <div class="menu-row">
            <text class="menu-item" @click="PenTerm">PenTerm</text>
            <text class="menu-item" @click="About">关于我们</text>
        </div>
    </div>
</template>

<style lang="less" scoped>
@import url('index.less');
</style>

<script>
import index from './index';
export default index;
</script>

