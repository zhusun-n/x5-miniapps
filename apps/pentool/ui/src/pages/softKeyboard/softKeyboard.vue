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
        <div class="editor-content">
            <text v-for="char in allChars" :key="char.id" :style="char.style" :class="{
                'cursor-overwrite': char.isCursor && editor && !editor.insertMode,
                'selected': char.isSelected
            }" class="editor-char">{{ char.text || ' ' }}</text>
        </div>
        <text class="pinyin-display" :style="{ width: candidates.length ? '176px' : '792px' }">{{ inputHint }}</text>
        <text v-for="candidate in candidateItems" :key="candidate.index"
            :class="{ 'candidate-selected': candidate.index === selectedCandidateIndex }"
            class="candidate-item" :style="candidate.style"
            @click="selectCandidate(candidate.index)">{{ candidate.display }}</text>
        <text v-for="key in keyboardKeys" :key="key.id" :style="key.style" class="key" @click="clicked(key.value)">{{
            key.displayText }}</text>
    </div>
</template>

<style lang="less" scoped>
@import url('softKeyboard.less');
</style>

<script>
import softKeyboard from './softKeyboard';
export default softKeyboard;
</script>
