import { DefaultNav } from '@payloadcms/next/rsc'
import { Children, cloneElement, isValidElement } from 'react'
import type { ComponentProps, ReactNode } from 'react'

// Payload 3.89 groups collections before globals, in first-appearance order.
// Keep its complete native navigation (permissions, links, preferences, logout),
// changing only the group array before it reaches DefaultNavClient.
const groupOrder = ['内容管理', '素材与链接', '内容整理', '互动管理', '站点管理', '系统管理']
type Group = { label: string; entities: unknown[] }
type NavNodeProps = { children?: ReactNode; groups?: Group[] }
const rank = (label: string) => {
  const index = groupOrder.indexOf(label)
  // New groups remain visible and are placed before the final auxiliary group.
  return index < 0 ? groupOrder.length - 1.5 : index
}
function orderGroups(node: ReactNode): ReactNode {
  return Children.map(node, (child) => {
    if (!isValidElement<NavNodeProps>(child)) return child
    if (Array.isArray(child.props.groups)) {
      return cloneElement(child, {
        groups: [...child.props.groups].sort((a, b) => rank(a.label) - rank(b.label)),
      })
    }
    return child.props.children === undefined
      ? child
      : cloneElement(child, { children: orderGroups(child.props.children) })
  })
}
export async function OrderedNav(props: ComponentProps<typeof DefaultNav>) {
  return orderGroups(await DefaultNav(props))
}
