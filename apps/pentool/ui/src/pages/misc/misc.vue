<template>
    <div class="screen">
        <div class="row">
            <text class="title">屏幕设置</text>
            <text class="message">{{ message }}</text>
            <text class="action" @click="refresh()">刷新</text>
            <text class="action" @click="handleBack">返回</text>
        </div>
        <text class="label">屏幕亮度    {{ brightness >= 0 ? brightness + '%' : '—' }}</text>
        <div class="row">
            <text v-for="v in levels" :key="'b'+v" :class="brightness === v ? 'option selected' : 'option'"
                @click="refresh('level',v)">{{ v }}%</text>
        </div>
        <text class="label">亮屏时间    {{ duration(timeout) }}</text>
        <div class="row">
            <text v-for="t in times" :key="'t'+t" :class="timeout === t ? 'option selected' : 'option'"
                @click="refresh('time',t)">{{ duration(t) }}</text>
        </div>
    </div>
</template>

<style lang="less" scoped>
@import './misc.less';
</style>

<script>
import misc from './misc';
export default misc;
</script>