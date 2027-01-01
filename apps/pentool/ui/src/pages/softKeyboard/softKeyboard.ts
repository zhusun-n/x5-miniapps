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

import { IME, ScanInput } from 'langningchen';
import Editor from '../../editor/editor';
import { defineComponent } from 'vue';
import { Candidate, Pinyin } from '../../@types/langningchen';
import { getCharWidth, getPositionWidth } from '../../utils/charUtils';
export type SoftKeyboardOption = {
    data: string;
};

// X5 Pro: 32px preview, 32px composition strip and five rows of keys.
const maxColumns = 99;
const maxLines = 2;
const candidateWidth = (word: string) => Math.min(616, word.length * 18 + 36);

const softKeyboard = defineComponent({
    data() {
        return {
            $page: {} as FalconPage<SoftKeyboardOption>,
            editor: null as Editor | null,
            isChineseMode: false,
            currentPinyin: '',
            candidates: [] as Candidate[],
            imeReady: false,
            initializing: false,
            imeError: false,
            closed: false,
            candidatePageIndex: 0,
            selectedCandidateIndex: 0,
            pinyinHistory: [] as Pinyin,
            hanZiHistory: '' as string,
        };
    },
    mounted() {
        this.editor = new Editor(maxColumns, maxLines);
        this.editor.handleInput(this.$page.loadOptions.data);
        this.$page.$npage.setSupportBack(false);
        this.$page.$npage.on("backpressed", this.close);
    },
    beforeDestroy() {
        this.$page.$npage.off("backpressed", this.close);
        ScanInput.deinitialize();
    },
    computed: {
        allChars() {
            if (!this.editor) return [];

            const chars: any[] = [];
            const { row, col } = this.editor.cursor.pos;
            const baseCharWidth = 8;
            const lineHeight = 16;

            const selectionRange = this.editor.selection.getNormalizedRange();
            const visibleLines = this.editor.getVisibleLines();

            visibleLines.forEach(lineInfo => {
                const { logicalRow, startCharIndex, displayRow, line } = lineInfo;
                const scrollOffsetWidth = getPositionWidth(line, startCharIndex, baseCharWidth);

                const maxVisibleWidth = this.editor!.maxColumns * baseCharWidth;

                let currentWidth = 0;
                let charIndex = startCharIndex;

                while (charIndex < line.length && currentWidth < maxVisibleWidth) {
                    const char = line[charIndex];
                    const charWidth = getCharWidth(char, baseCharWidth);

                    if (currentWidth + charWidth > maxVisibleWidth) {
                        break;
                    }

                    const isCursor = (logicalRow === row && charIndex === col);
                    let isSelected = false;

                    if (selectionRange) {
                        const { start, end } = selectionRange;
                        if (logicalRow > start.row && logicalRow < end.row) {
                            isSelected = true;
                        } else if (logicalRow === start.row && logicalRow === end.row) {
                            isSelected = charIndex >= start.col && charIndex < end.col;
                        } else if (logicalRow === start.row) {
                            isSelected = charIndex >= start.col;
                        } else if (logicalRow === end.row) {
                            isSelected = charIndex < end.col;
                        }
                    }

                    chars.push({
                        id: `char-${logicalRow}-${charIndex}`,
                        text: char,
                        isCursor,
                        isSelected,
                        style: {
                            position: 'absolute',
                            left: `${currentWidth}px`,
                            top: `${displayRow * lineHeight}px`,
                            width: `${charWidth}px`,
                            height: `${lineHeight}px`
                        }
                    });

                    if (isCursor && this.editor && this.editor.insertMode) {
                        chars.push({
                            id: `cursor-line-${logicalRow}-${charIndex}`,
                            text: '',
                            isCursor: false,
                            isSelected: false,
                            style: {
                                position: 'absolute',
                                left: `${currentWidth}px`,
                                top: `${displayRow * lineHeight}px`,
                                width: '1px',
                                height: `${lineHeight}px`,
                                backgroundColor: 'white',
                                zIndex: 7
                            }
                        });
                    }

                    currentWidth += charWidth;
                    charIndex++;
                }

                if (logicalRow === row && col >= startCharIndex && col >= line.length) {
                    const cursorWidth = getPositionWidth(line, col, baseCharWidth) - scrollOffsetWidth;

                    if (cursorWidth >= 0 && cursorWidth < maxVisibleWidth) {
                        chars.push({
                            id: `char-${logicalRow}-${col}`,
                            text: ' ',
                            isCursor: true,
                            isSelected: false,
                            style: {
                                position: 'absolute',
                                left: `${cursorWidth}px`,
                                top: `${displayRow * lineHeight}px`,
                                width: `${baseCharWidth}px`,
                                height: `${lineHeight}px`
                            }
                        });

                        if (this.editor && this.editor.insertMode) {
                            chars.push({
                                id: `cursor-line-${logicalRow}-${col}`,
                                text: '',
                                isCursor: false,
                                isSelected: false,
                                style: {
                                    position: 'absolute',
                                    left: `${cursorWidth}px`,
                                    top: `${displayRow * lineHeight}px`,
                                    width: '1px',
                                    height: `${lineHeight}px`,
                                    backgroundColor: 'white',
                                    zIndex: 7
                                }
                            });
                        }
                    }
                }
            });

            return chars;
        },

        keyboardKeys(this: any) {
            const keyHeight = 38;
            const standardKeyWidth = 44;
            const fontSize = 20;

            const keyboardLayout = [
                [
                    { value: '`', displayText: '`' },
                    { value: '1', displayText: '1' },
                    { value: '2', displayText: '2' },
                    { value: '3', displayText: '3' },
                    { value: '4', displayText: '4' },
                    { value: '5', displayText: '5' },
                    { value: '6', displayText: '6' },
                    { value: '7', displayText: '7' },
                    { value: '8', displayText: '8' },
                    { value: '9', displayText: '9' },
                    { value: '0', displayText: '0' },
                    { value: '-', displayText: '-' },
                    { value: '=', displayText: '=' },
                    { value: 'Backspace', displayText: '退格', width: 2 },
                    { value: 'Insert', displayText: 'ins' },
                    { value: 'Home', displayText: 'hm' },
                    { value: 'PageUp', displayText: 'pu' },
                ],
                [
                    { value: 'Tab', displayText: 'Tab', width: 1.5 },
                    { value: 'q', displayText: 'Q' },
                    { value: 'w', displayText: 'W' },
                    { value: 'e', displayText: 'E' },
                    { value: 'r', displayText: 'R' },
                    { value: 't', displayText: 'T' },
                    { value: 'y', displayText: 'Y' },
                    { value: 'u', displayText: 'U' },
                    { value: 'i', displayText: 'I' },
                    { value: 'o', displayText: 'O' },
                    { value: 'p', displayText: 'P' },
                    { value: '[', displayText: '[' },
                    { value: ']', displayText: ']' },
                    { value: '\\', displayText: '\\', width: 1.5 },
                    { value: 'Delete', displayText: 'del' },
                    { value: 'End', displayText: 'ed' },
                    { value: 'PageDown', displayText: 'pd' },
                ],
                [
                    { value: 'CapsLock', displayText: 'Caps', width: 2 },
                    { value: 'a', displayText: 'A' },
                    { value: 's', displayText: 'S' },
                    { value: 'd', displayText: 'D' },
                    { value: 'f', displayText: 'F' },
                    { value: 'g', displayText: 'G' },
                    { value: 'h', displayText: 'H' },
                    { value: 'j', displayText: 'J' },
                    { value: 'k', displayText: 'K' },
                    { value: 'l', displayText: 'L' },
                    { value: ';', displayText: ';' },
                    { value: "'", displayText: "'" },
                    { value: 'Enter', displayText: this.currentPinyin ? '拼音' : '换行', width: 2 },
                    { value: 'Cancel', displayText: '取消', width: 1.5 },
                    { value: 'Close', displayText: '完成', width: 1.5 },
                ],
                [
                    { value: 'Shift', displayText: 'Shift', width: 2.5 },
                    { value: 'z', displayText: 'Z' },
                    { value: 'x', displayText: 'X' },
                    { value: 'c', displayText: 'C' },
                    { value: 'v', displayText: 'V' },
                    { value: 'b', displayText: 'B' },
                    { value: 'n', displayText: 'N' },
                    { value: 'm', displayText: 'M' },
                    { value: ',', displayText: ',' },
                    { value: '.', displayText: '.' },
                    { value: '/', displayText: '/' },
                    { value: 'Shift', displayText: 'Shift', width: 2.5 },
                    { value: 'ArrowUp', displayText: '↑', leftOffset: 1 },
                ],
                [
                    { value: 'Control', displayText: 'Ctrl', width: 1.5 },
                    { value: 'Zh', displayText: this.isChineseMode ? '中文' : '英文', width: 2 },
                    { value: ' ', displayText: this.candidates.length ? '选词' : '空格', width: 8 },
                    { value: 'Scan', displayText: '扫描', width: 2 },
                    { value: 'Control', displayText: 'Ctrl', width: 1.5 },
                    { value: 'ArrowLeft', displayText: '←' },
                    { value: 'ArrowDown', displayText: '↓' },
                    { value: 'ArrowRight', displayText: '→' },
                ],
            ];

            const generatedKeys: any[] = [];
            let keyId = 0;

            keyboardLayout.forEach((row, rowIndex) => {
                let currentX = 4;
                const currentY = 64 + rowIndex * keyHeight;
                row.forEach((keyConfig) => {
                    const keyWidth = Math.round((keyConfig.width || 1) * standardKeyWidth);
                    const isActive = this.isKeyActive(keyConfig.value);
                    if (keyConfig.leftOffset) { currentX += keyConfig.leftOffset * standardKeyWidth; }
                    let displayText = keyConfig.displayText;
                    if (this.editor && this.editor.shiftPressed &&
                        keyConfig.value.trim().length == 1 &&
                        !/[a-zA-Z]/.test(keyConfig.value)) {
                        displayText = this.editor.getShiftedChar(keyConfig.value);
                    }
                    generatedKeys.push({
                        id: `key-${keyId++}`,
                        value: keyConfig.value,
                        displayText,
                        isActive,
                        style: {
                            left: `${currentX}px`,
                            top: `${currentY}px`,
                            width: `${keyWidth}px`,
                            height: `${keyHeight}px`,
                            backgroundColor: keyConfig.value === 'Close' ? '#007acc'
                                : keyConfig.value === 'Cancel' ? '#414751'
                                : isActive ? '#185d78' : '#222831',
                            lineHeight: `${keyHeight}px`,
                            fontSize: `${fontSize}px`,
                        },
                    });
                    currentX += keyWidth;
                });
            });
            return generatedKeys;
        },

        candidatePages(): Candidate[][] {
            const pages: Candidate[][] = [];
            let page: Candidate[] = [];
            let width = 0;
            for (const candidate of this.candidates) {
                const size = candidateWidth(candidate.hanZi);
                if (page.length === 9 || width + size > 616) {
                    pages.push(page);
                    page = [];
                    width = 0;
                }
                page.push(candidate);
                width += size;
            }
            if (page.length) pages.push(page);
            return pages;
        },
        visibleCandidates(): Candidate[] {
            return this.candidatePages[this.candidatePageIndex] || [];
        },
        candidateItems() {
            let left = 180;
            return this.visibleCandidates.map((candidate, index) => {
                const width = candidateWidth(candidate.hanZi);
                const style = { left: left + 'px', width: width + 'px' };
                left += width;
                return { index, style, display: (index + 1) + '.' + candidate.hanZi };
            });
        },
        inputHint(): string {
            if (this.initializing) return '正在加载拼音词库…';
            if (this.imeError) return '词库加载失败，点击英文键重试';
            if (!this.currentPinyin) return this.isChineseMode ? '中文拼音   空格选词   − / = 翻页' : '英文输入   点击「英文」切换拼音';
            const page = this.candidatePages.length > 1
                ? ' ' + (this.candidatePageIndex + 1) + '/' + this.candidatePages.length : '';
            return this.currentPinyin.slice(-13) + page;
        },
    },

    methods: {
        close() {
            this.finishInput(true);
        },
        finishInput(commit: boolean) {
            if (this.closed || !this.editor) return;
            this.closed = true;
            if (commit) this.commitPinyin();
            try {
                $falcon.trigger('softKeyboard', commit
                    ? { value: this.editor.textBuffer.data.join('\n') }
                    : { cancelled: true });
            } finally {
                this.$page.finish();
            }
        },
        commitPinyin() {
            if (!this.currentPinyin) return;
            this.editor!.handleInput(this.currentPinyin);
            this.updatePinyin('');
        },
        async toggleLanguage() {
            if (!this.imeReady) {
                this.initializing = true;
                this.imeError = false;
                try {
                    await IME.initialize();
                    this.imeReady = true;
                } catch {
                    this.imeError = true;
                    return;
                } finally {
                    this.initializing = false;
                }
            }
            if (this.closed) return;
            this.commitPinyin();
            this.isChineseMode = !this.isChineseMode;
        },
        clicked(key: string) {
            if (this.closed || !this.editor) return;
            if (key === 'Close' || key === 'Cancel') return this.finishInput(key === 'Close');
            if (this.initializing) return;
            if (key === 'Zh') return this.toggleLanguage();
            if (this.isChineseMode) this.handleChineseInput(key);
            else this.editor.pressKey(key);
            this.$forceUpdate();
        },
        handlePunctuationInput(key: string) {
            const fullWidthPunctuationMap = new Map<string, string>([
                [',', '，'],
                ['.', '。'],
                [';', '；'],
                [':', '：'],
                ['?', '？'],
                ['!', '！'],
                ['(', '（'],
                [')', '）'],
                ['[', '【'],
                [']', '】'],
                ['"', '“”'],
                ["'", "‘’"],
                ['<', '《'],
                ['>', '》'],
                ['\\', '、'],
                ['/', '、'],
                ['_', '——'],
                ['$', '￥'],
                ['^', '……'],
                ['`', '·'],
            ]);

            const symbol = this.editor!.shiftPressed ? this.editor!.getShiftedChar(key) : key;
            const converted = fullWidthPunctuationMap.get(symbol);
            if (converted) this.editor!.handleInput(converted);
            else this.editor!.pressKey(key);
        },
        handleChineseInput(key: string) {
            if (!this.editor!.controlPressed && !this.editor!.shiftPressed && /^[a-zA-Z]$/.test(key)) {
                this.updatePinyin(this.currentPinyin + key.toLowerCase());
            } else if (key === 'Backspace' && this.currentPinyin.length > 0) {
                this.updatePinyin(this.currentPinyin.slice(0, -1));
            } else if (key === 'Enter' && this.currentPinyin) {
                this.commitPinyin();
            } else if (this.candidates.length > 0) {
                if (/^[1-9]$/.test(key)) {
                    const index = parseInt(key) - 1;
                    if (index < this.visibleCandidates.length) {
                        this.selectCandidate(index);
                    }
                } else if (key === ' ') {
                    this.selectCandidate(this.selectedCandidateIndex);
                } else if (key === '=' || key === 'PageDown') {
                    this.nextCandidatePage();
                } else if (key === '-' || key === 'PageUp') {
                    this.prevCandidatePage();
                } else if (key === 'ArrowLeft') {
                    if (this.selectedCandidateIndex > 0) {
                        this.selectedCandidateIndex--;
                    } else if (this.candidatePageIndex > 0) {
                        this.prevCandidatePage();
                        this.selectedCandidateIndex = this.visibleCandidates.length - 1;
                    }
                } else if (key === 'ArrowRight') {
                    if (this.selectedCandidateIndex < this.visibleCandidates.length - 1) {
                        this.selectedCandidateIndex++;
                    } else {
                        this.nextCandidatePage();
                    }
                } else {
                    if (key.length === 1) {
                        this.selectCandidate(this.selectedCandidateIndex);
                        this.commitPinyin();
                    }
                    this.handlePunctuationInput(key);
                }
            } else {
                if (key.length === 1) this.commitPinyin();
                this.handlePunctuationInput(key);
            }
        },

        updatePinyin(newPinyin: string) {
            this.currentPinyin = newPinyin;
            if (!newPinyin) {
                this.pinyinHistory = [];
                this.hanZiHistory = '';
            }
            this.candidates = newPinyin ? IME.getCandidates(newPinyin) : [];
            this.candidatePageIndex = 0;
            this.selectedCandidateIndex = 0;
        },

        selectCandidate(index: number) {
            if (index >= 0 && index < this.visibleCandidates.length) {
                const candidate = this.visibleCandidates[index];
                this.editor!.handleInput(candidate.hanZi);
                IME.updateWordFrequency(candidate.pinyin, candidate.hanZi);
                this.pinyinHistory.push(...candidate.pinyin);
                this.hanZiHistory += candidate.hanZi;
                const newPinyin = this.currentPinyin.slice(candidate.pinyin.join('').length);
                if (!newPinyin && this.hanZiHistory !== candidate.hanZi) {
                    IME.updateWordFrequency(this.pinyinHistory, this.hanZiHistory);
                }
                this.updatePinyin(newPinyin);
            }
        },

        nextCandidatePage() {
            if (this.candidatePageIndex < this.candidatePages.length - 1) {
                this.candidatePageIndex++;
                this.selectedCandidateIndex = 0;
            }
        },

        prevCandidatePage() {
            if (this.candidatePageIndex > 0) {
                this.candidatePageIndex--;
                this.selectedCandidateIndex = 0;
            }
        },

        isKeyActive(key: any) {
            if (!this.editor) return false;
            switch (key) {
                case 'CapsLock':
                    return this.editor.capsLock;
                case 'Shift':
                    return this.editor.shiftPressed;
                case 'Control':
                    return this.editor.controlPressed;
                case 'Insert':
                    return this.editor.insertMode;
                case 'Scan':
                    return this.editor.scanEnabled;
                default:
                    return false;
            }
        }
    },
});

export default softKeyboard;
