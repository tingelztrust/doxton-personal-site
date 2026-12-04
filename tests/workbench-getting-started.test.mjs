import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {parseHTML} from 'linkedom'
import {Workbench} from '../apps/cms/src/components/Workbench.tsx'

const renderWorkbench = () => {
  const {document} = parseHTML(renderToStaticMarkup(React.createElement(Workbench)))
  return document
}

test('workbench offers a collapsed Chinese first-use guide on demand', () => {
  const document = renderWorkbench()
  const guide = document.querySelector('details')

  assert.ok(guide, 'the workbench should include a first-use guide')
  assert.equal(guide.hasAttribute('open'), false, 'the guide should not take space until requested')
  assert.match(guide.querySelector('summary')?.textContent || '', /新手入门/)
})

test('guide links directly to site name and homepage settings using their admin labels', () => {
  const guide = renderWorkbench().querySelector('details')
  assert.ok(guide)

  assert.match(guide.textContent, /网站名称/)
  assert.match(guide.textContent, /首页标题/)
  assert.match(guide.textContent, /首页简介/)
  const links = Array.from(guide.querySelectorAll('a')).map(link => ({
    href: link.getAttribute('href'),
    label: link.textContent,
  }))
  assert.ok(links.some(link => link.href === '/admin/globals/site-settings' && link.label === '网站设置'))
  assert.ok(links.some(link => link.href === '/admin/globals/homepage' && link.label === '首页内容'))
})

test('guide explains how to draft and publish a first article', () => {
  const guide = renderWorkbench().querySelector('details')
  assert.ok(guide)

  const createLink = Array.from(guide.querySelectorAll('a')).find(link => link.getAttribute('href') === '/admin/collections/posts/create')
  assert.equal(createLink?.textContent, '写文章')
  assert.match(guide.textContent, /标题/)
  assert.match(guide.textContent, /正文/)
  assert.match(guide.textContent, /保存草稿/)
  assert.match(guide.textContent, /草稿不会公开/)
  assert.match(guide.textContent, /发布/)
})

test('guide points to the real site and the existing publishing status panel', () => {
  const document = renderWorkbench()
  const guide = document.querySelector('details')
  assert.ok(guide)

  const siteLink = Array.from(guide.querySelectorAll('a')).find(link => link.getAttribute('href') === '/api/open-site')
  assert.equal(siteLink?.textContent, '打开网站 ↗')
  assert.equal(siteLink?.getAttribute('target'), '_blank')
  assert.match(siteLink?.getAttribute('rel') || '', /noreferrer/)
  assert.match(guide.textContent, /网站发布/)
  assert.match(guide.textContent, /发布成功/)
  assert.match(document.querySelector('.tt-workbench__status')?.textContent || '', /网站发布/)
})
