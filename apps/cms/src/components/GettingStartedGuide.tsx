import React from 'react'

export function GettingStartedGuide() {
  return <details className="tt-workbench__guide">
    <summary>第一次使用？打开新手入门</summary>
    <ol>
      <li><strong>先改网站名称。</strong>打开 <a href="/admin/globals/site-settings">网站设置</a>，在「基本资料」修改「网站名称」，然后点「保存」。</li>
      <li><strong>再改首页。</strong>打开 <a href="/admin/globals/homepage">首页内容</a>，修改「首页标题」和「首页简介」，然后点「保存」。</li>
      <li><strong>写第一篇文章。</strong>打开 <a href="/admin/collections/posts/create">写文章</a>，填写「标题」和「正文」。先点「保存草稿」检查内容，草稿不会公开；确认后点「发布」。</li>
      <li><strong>查看真实网站。</strong>发布后回到本页下方「网站发布」查看进度；显示「发布成功」后，<a href="/api/open-site" target="_blank" rel="noreferrer">打开网站 ↗</a> 查看实际效果。</li>
    </ol>
  </details>
}
