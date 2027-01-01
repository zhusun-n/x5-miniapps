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
      <div class="file-toolbar">
        <text class="btn btn-primary" @click="goBack">上级</text>
        <text class="file-path">{{ currentPath }}</text>
        <text class="btn btn-info" @click="refreshDirectory">刷新</text>
        <text class="btn btn-primary" @click="$page.finish()">返回</text>
      </div>
      <div class="file-toolbar">
        <text class="item-input" @click="searchFiles">{{ searchKeyword || '搜索当前目录' }}</text>
        <text v-if="searchKeyword" class="btn btn-info" @click="clearSearch">清除</text>
        <text class="file-stats">{{ totalFiles }} 项 · {{ formatSize(totalSize) }}</text>
        <text class="btn btn-info" @click="toggleHiddenFiles">{{ showHiddenFiles ? '隐藏点文件' : '显示点文件' }}</text>
        <text class="btn btn-success" @click="createNewFile">新建文件</text>
        <text class="btn btn-success" @click="createNewDirectory">新建目录</text>
      </div>
      <scroller :key="currentPath" class="file-list" scroll-direction="vertical" :show-scrollbar="true">
        <div v-if="filteredFiles.length === 0" class="file-empty">
          <text class="empty-title">目录为空</text>
          <text v-if="searchKeyword" class="empty-description">没有找到匹配的文件</text>
          <text v-else class="empty-description">点击上方按钮创建文件或目录</text>
        </div>
        
        <div v-for="file in filteredFiles" :key="file.fullPath" class="file-item">
          <div class="file-details" @click="openItem(file)" @contextmenu="openContextMenu($event, file)">
            <text :class="getFileIconClass(file)">{{ file.icon }}</text>
            <text class="file-name">{{ file.name }}</text>
            <text class="file-size">{{ file.sizeFormatted }}</text>
            <text class="file-date">{{ file.modifiedTimeFormatted }}</text>
          </div>
          <div class="file-actions">
            <text @click="renameItem(file)" class="btn btn-warning">重命名</text>
            <text @click="deleteItem(file)" class="btn btn-danger">删除</text>
          </div>
        </div>
      </scroller>
    </div>
    
    <!-- 上下文菜单 -->
    <div v-if="showContextMenu" class="modal-shade" @click="showContextMenu = false"></div>
    <div v-if="showContextMenu && selectedFile" class="context-menu" 
         :style="{ left: contextMenuX + 'px', top: contextMenuY + 'px' }">
      <div @click="executeContextMenu('open')" class="menu-item">打开</div>
      <div @click="executeContextMenu('rename')" class="menu-item">重命名</div>
      <div @click="executeContextMenu('delete')" class="menu-item">删除</div>
      <div @click="executeContextMenu('copy_path')" class="menu-item">复制路径</div>
      <div @click="executeContextMenu('properties')" class="menu-item">属性</div>
    </div>
    
    <div v-if="pendingDelete" class="modal-shade">
      <div class="confirm-modal">
        <text class="confirm-title">{{ secondStep ? '高风险目录 · 最后确认（2/2）' : highRisk ? '高风险目录 · 确认删除（1/2）' : '确认删除' }}</text>
        <scroller class="confirm-path" scroll-direction="vertical" :show-scrollbar="true">
          <text class="path-text">{{ pendingDelete.fullPath }}</text>
        </scroller>
        <text class="confirm-message">{{ secondStep ? '删除可能导致系统或应用无法运行，所有子目录和文件都将永久删除。' :
          pendingDelete.type === 'directory' ? '将删除这个目录及其中的全部内容，无法撤销。' :
          pendingDelete.type === 'link' ? '只删除符号链接，保留链接指向的内容。' : '文件将被永久删除，无法撤销。' }}</text>
        <div v-if="secondStep" class="confirm-buttons" key="final">
          <text class="confirm-action destructive" @click="executeConfirmAction(true)">永久删除</text>
          <text class="confirm-action" @click="cancelConfirmAction">取消</text>
        </div>
        <div v-else class="confirm-buttons" key="initial">
          <text class="confirm-action" @click="cancelConfirmAction">取消</text>
          <text class="confirm-action destructive" @click="executeConfirmAction(false)">{{ highRisk ? '继续确认' : '删除' }}</text>
        </div>
      </div>
    </div>

    <Loading />
    <ToastMessage />
  </div>
</template>

<style lang="less" scoped>
@import url('fileManager.less');
</style>

<script>
import fileManager from './fileManager';
import Loading from '../../components/Loading.vue';
import ToastMessage from '../../components/ToastMessage.vue';
export default {
  ...fileManager,
  components: {
    Loading,
    ToastMessage
  }
};
</script>