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
    <div class="about">
        <div class="row">
            <text class="title">关于 PenTool   ·   {{ version }}</text>
            <text class="action" @click="goToUpdate">上游更新</text>
            <text class="action" @click="handleBackPress">返回</text>
        </div>
        <div class="profile">
            <text class="maintainer">X5 适配与维护    @zhusun_n</text>
            <text class="url">github.com/zhusun-n</text>
        </div>
        <text class="detail">项目仓库    github.com/zhusun-n/x5-miniapps</text>
        <text class="detail">原核心开发    @wyxdlz54188    @langningchen</text>
        <text class="detail">上游项目    penosext/miniapp     ·     GNU GPL v3.0</text>
    </div>
</template>

<style lang="less" scoped>
@import url('about.less');
</style>

<script>
import about from './about';
export default {
    ...about
};
</script>
