import * as monaco from 'monaco-editor/editor/editor.api.js';
import 'monaco-editor/features/register.all.js';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import { dimOf, type Theme } from './themes';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

const words = (s: string) => s.trim().split(/\s+/);
const KEYWORDS = words('and break continue do else elseif end export false for function if in local nil not or repeat return then true type until while');
const GLOBALS = words('assert error getmetatable ipairs next pairs pcall print rawequal rawget rawset require select setmetatable tonumber tostring typeof unpack warn xpcall game workspace script shared');
const LIBRARIES: Record<string, string[]> = {
  task: words('wait spawn defer delay cancel synchronize desynchronize'),
  math: words('abs ceil clamp cos floor huge lerp log max min noise pi pow random round sign sin sqrt tan'),
  string: words('byte char find format gmatch gsub len lower match rep reverse split sub upper'),
  table: words('clear clone concat create find freeze insert move pack remove sort unpack'),
  coroutine: words('close create isyieldable resume running status wrap yield'),
  os: words('clock date time'),
  Instance: ['new'],
  Vector3: ['new', 'zero', 'one'],
  Vector2: ['new'],
  CFrame: ['new', 'lookAt', 'Angles'],
  Color3: ['new', 'fromRGB', 'fromHSV', 'fromHex'],
  UDim2: ['new', 'fromScale', 'fromOffset'],
  Enum: [],
};
// The executor API listed by the original OrionUI editor.
const EXECUTOR = words(`getgenv getrenv getreg getgc getsenv hookfunction hookmetamethod newcclosure clonefunction cloneref checkcaller
  islclosure iscclosure getcallingscript loadstring identifyexecutor firesignal fireclickdetector fireproximityprompt firetouchinterest
  getconnections getloadedmodules getnilinstances getinstances getscripts gethui setfpscap isrbxactive writefile readfile appendfile
  isfile isfolder makefolder listfiles delfile request setclipboard queue_on_teleport`);
const SERVICES = words('Players ReplicatedStorage ReplicatedFirst RunService UserInputService TweenService Lighting Workspace StarterGui HttpService TeleportService MarketplaceService SoundService CollectionService PathfindingService Debris ContextActionService GuiService TextChatService');
const SNIPPETS: [string, string][] = [
  ['if', 'if ${1:condition} then\n\t$0\nend'],
  ['for i', 'for ${1:i} = ${2:1}, ${3:10} do\n\t$0\nend'],
  ['for in', 'for ${1:key}, ${2:value} in ${3:items} do\n\t$0\nend'],
  ['while', 'while ${1:true} do\n\t$0\n\ttask.wait()\nend'],
  ['function', 'local function ${1:name}(${2:})\n\t$0\nend'],
  ['GetService', `game:GetService("\${1|${SERVICES.join(',')}|}")`],
  ['LocalPlayer', 'game:GetService("Players").LocalPlayer'],
  ['Connect', '${1:event}:Connect(function(${2:})\n\t$0\nend)'],
  ['pcall block', 'local ok, err = pcall(function()\n\t$0\nend)\nif not ok then\n\twarn(err)\nend'],
];

monaco.languages.register({ id: 'luau', extensions: ['.lua', '.luau'] });
monaco.languages.setMonarchTokensProvider('luau', {
  keywords: KEYWORDS,
  globals: [...GLOBALS, ...EXECUTOR],
  libraries: Object.keys(LIBRARIES),
  tokenizer: {
    root: [
      [/[a-zA-Z_]\w*(?=\s*[({"'])/, { cases: { '@keywords': 'keyword', '@globals': 'global', '@default': 'function' } }],
      [/[a-zA-Z_]\w*/, { cases: { '@keywords': 'keyword', '@globals': 'global', '@libraries': 'type', '@default': 'identifier' } }],
      [/--\[(=*)\[/, 'comment', '@longComment.$1'],
      [/--.*$/, 'comment'],
      [/\[(=*)\[/, 'string', '@longString.$1'],
      [/0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][-+]?\d+)?/, 'number'],
      [/["'`]/, 'string', '@quoted.$0'],
      [/[{}()[\]]/, '@brackets'],
      [/[-+*/%^#=~<>:;,.|&?]+/, 'delimiter'],
    ],
    longComment: [
      [/\](=*)\]/, { cases: { '$1==$S2': { token: 'comment', next: '@pop' }, '@default': 'comment' } }],
      [/[^\]]+|./, 'comment'],
    ],
    longString: [
      [/\](=*)\]/, { cases: { '$1==$S2': { token: 'string', next: '@pop' }, '@default': 'string' } }],
      [/[^\]]+|./, 'string'],
    ],
    quoted: [
      [/\\./, 'string.escape'],
      [/["'`]/, { cases: { '$0==$S2': { token: 'string', next: '@pop' }, '@default': 'string' } }],
      [/[^\\"'`]+$/, 'string', '@pop'],
      [/[^\\"'`]+/, 'string'],
    ],
  },
});
monaco.languages.setLanguageConfiguration('luau', {
  comments: { lineComment: '--', blockComment: ['--[[', ']]'] },
  brackets: [['{', '}'], ['[', ']'], ['(', ')']],
  autoClosingPairs: ['{}', '[]', '()', '""', "''", '``'].map(([open, close]) => ({ open, close, notIn: open === close ? ['string', 'comment'] : [] })),
  indentationRules: {
    increaseIndentPattern: /^((?!--).)*(\b(else|then|do|repeat)\b|\bfunction\b[^)]*\)|[{(])\s*$/,
    decreaseIndentPattern: /^\s*(elseif|else|end|until|\}|\))/,
  },
});

const { CompletionItemKind: Kind, CompletionItemInsertTextRule: Rule } = monaco.languages;
monaco.languages.registerCompletionItemProvider('luau', {
  triggerCharacters: ['.', ':'],
  provideCompletionItems(model, position) {
    const word = model.getWordUntilPosition(position);
    const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
    const before = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
    const item = (label: string, kind: monaco.languages.CompletionItemKind, insertText: string, detail: string) => ({
      label, kind, insertText, detail, range, insertTextRules: Rule.InsertAsSnippet,
    });
    const owner = /(\w+)[.:]$/.exec(before)?.[1];
    if (owner) return { suggestions: (Object.hasOwn(LIBRARIES, owner) ? LIBRARIES[owner] : []).map((m) => item(m, Kind.Method, m, owner)) };
    // Names already used in this script come first.
    const known = new Set([...GLOBALS, ...EXECUTOR, ...KEYWORDS, ...Object.keys(LIBRARIES), word.word]);
    const own = new Set(model.getValue().match(/[a-zA-Z_]\w{2,}/g)?.filter((w) => !known.has(w)));
    return {
      suggestions: [
        ...[...own].map((w) => ({ ...item(w, Kind.Variable, w, 'This script'), sortText: `0${w}` })),
        ...SNIPPETS.map(([label, text]) => item(label, Kind.Snippet, text, 'Snippet')),
        ...GLOBALS.map((g) => item(g, Kind.Function, g, 'Global')),
        ...EXECUTOR.map((g) => item(g, Kind.Function, g, 'Executor')),
        ...Object.keys(LIBRARIES).map((l) => item(l, Kind.Module, l, 'Library')),
        ...KEYWORDS.map((k) => item(k, Kind.Keyword, k, 'Keyword')),
      ],
    };
  },
});

export function setEditorTheme(t: Theme) {
  const c = t.light
    ? { keyword: 'a626a4', string: '3c7d2f', number: 'b0560f', type: '0e7490', fn: '2f5fd0', fn2: '#2f5fd0' }
    : { keyword: 'c792ea', string: 'a5d6a7', number: 'f2b482', type: '7fd4c9', fn: '8ab4ff', fn2: '#8ab4ff' };
  const plain = (hex: string) => hex.slice(1);
  monaco.editor.defineTheme('orion', {
    base: t.light ? 'vs' : 'vs-dark',
    inherit: true,
    rules: [
      { token: '', foreground: plain(t.text) },
      { token: 'comment', foreground: plain(dimOf(t)), fontStyle: 'italic' },
      { token: 'keyword', foreground: c.keyword },
      { token: 'string', foreground: c.string },
      { token: 'string.escape', foreground: c.number },
      { token: 'number', foreground: c.number },
      { token: 'type', foreground: c.type },
      { token: 'global', foreground: c.type },
      { token: 'function', foreground: c.fn },
      { token: 'delimiter', foreground: plain(t.muted) },
    ],
    colors: {
      'editor.background': '#00000000',
      'editorCursor.foreground': t.text,
      'editor.selectionBackground': `${t.accent}38`,
      'editor.inactiveSelectionBackground': `${t.accent}20`,
      'editorSuggestWidget.background': t.card,
      'editorSuggestWidget.border': '#00000000',
      'editorSuggestWidget.highlightForeground': c.fn2,
      'editorSuggestWidget.focusHighlightForeground': c.fn2,
      'editorSuggestWidget.selectedForeground': t.text,
      'editor.foreground': t.text,
      'editorLineNumber.foreground': t.dim,
      'editorLineNumber.activeForeground': t.text,
      'editor.lineHighlightBackground': `${t.raised}80`,
      'editor.lineHighlightBorder': '#00000000',
      'editorIndentGuide.background1': t.line,
      'editorIndentGuide.activeBackground1': t.dim,
      'editorWidget.background': t.card,
      'editorWidget.border': t.line,
      'editorSuggestWidget.selectedBackground': t.raised,
      'list.hoverBackground': t.raised,
      'scrollbar.shadow': '#00000000',
      'scrollbarSlider.background': `${t.dim}40`,
      'scrollbarSlider.hoverBackground': `${t.dim}70`,
      focusBorder: '#00000000',
    },
  });
  monaco.editor.setTheme('orion');
}
export { monaco };
