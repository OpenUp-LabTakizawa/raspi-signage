"use server"

import { requireSession } from "@/src/auth/guard"
import { query, queryOne } from "@/src/db/client"
import type { ContentItem } from "@/src/db/types"
import { getStorage } from "@/src/storage"

// Upload content (image / video) and append it to the order's hidden list.
// Storage backend is Vercel Blob in production and S3-compatible (RustFS)
// for local development. Authenticated.
export async function postContent(
  docId: string,
  content: File,
  type: ContentItem["type"],
  duration: number,
): Promise<void> {
  await requireSession()
  if (!content.name) {
    return
  }

  const contentsRow = await queryOne<{ area_id: string }>(
    `SELECT area_id
       FROM contents
      WHERE deleted = false AND order_id = $1
      LIMIT 1`,
    [docId],
  )
  if (!contentsRow) {
    return
  }

  const areaId = contentsRow.area_id
  let publicUrl: string
  try {
    const storage = getStorage()
    const result = await storage.upload(
      areaId,
      content.name,
      content,
      content.type || undefined,
    )
    publicUrl = result.url
  } catch {
    return
  }

  let viewTime = 2000
  if (duration !== 0) {
    viewTime = duration
  }

  // Append against the current row, not a stale snapshot of its hidden list.
  // Concurrent uploads must not overwrite each other's newly added items.
  const item: ContentItem = {
    fileName: content.name,
    path: publicUrl,
    type,
    viewTime,
  }
  await query("UPDATE orders SET hidden = hidden || $2::jsonb WHERE id = $1", [
    docId,
    JSON.stringify([item]),
  ])
}
