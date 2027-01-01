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
    <div class="keyboard">
        <text class="preview">{{ preview }}</text>
        <text v-for="key in keys" :key="key.slot" :style="key.style" class="key"
            @touchstart="startKey(key.id)" @touchend="stopRepeat" @touchcancel="stopRepeat"
            @click="tapSlot(key.slot)">{{ key.label }}</text>
        <VoicePanel v-if="voice.phase !== 'idle'" :state="voice" @cancel="cancelVoice"
            @toggle="toggleVoice" @end="endVoice" @keyboard="systemKeyboard" @retry="dictate" />
    </div>
</template>

<style lang="less" scoped>
@import url('softKeyboard.less');
</style>

<script>
import VoicePanel from '../../components/VoicePanel.vue';
import softKeyboard from './softKeyboard';
export default { ...softKeyboard, components: { VoicePanel } };
</script>
