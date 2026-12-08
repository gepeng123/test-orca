/**
 * Default sample rich text document displayed on first visit or when restoring sample content.
 */

export const SAMPLE_TITLE = '欢迎使用 Orca 富文本编辑器';

export const SAMPLE_HTML = `<h1>欢迎使用 Orca 富文本编辑器</h1>
<p>这是一款简洁现代、开箱即用的 <strong>富文本编辑器</strong>，支持 <em>常用排版</em>、<u>下划线</u>、<s>删除线</s> 以及 <code>行内代码</code> 等完整编辑能力。</p>
<h2>核心特性一览</h2>
<ul>
  <li><strong>完整格式工具栏</strong>：支持 H1/H2/H3 标题、加粗、斜体、下划线、删除线、代码、引用、列表、分割线、对齐与链接编辑。</li>
  <li><strong>源码查看与导出</strong>：实时切换查看 <code>HTML</code> 与 <code>Markdown</code> 源码，支持一键复制或下载导出文件。</li>
  <li><strong>本地自动保存</strong>：内容自动持久保存到浏览器 <code>localStorage</code>，支持快照恢复与一键重置。</li>
</ul>
<blockquote>
  <p>提示：按下 <code>Ctrl + B</code>、<code>Ctrl + I</code>、<code>Ctrl + U</code> 或 <code>Ctrl + K</code> 可快速触发常用格式，点击右上角键盘图标查看全部快捷键。</p>
</blockquote>
<h3>代码示例</h3>
<pre><code>function greet(name) {
  return \`Hello, \${name}! Welcome to Rich Text Editor.\`;
}</code></pre>
<hr>
<p>试试编辑任意段落，或者访问 <a href="https://github.com/gepeng123/test-orca" target="_blank" rel="noopener noreferrer">项目仓库</a> 了解更多。</p>`;
