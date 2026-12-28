import { describe, expect, test } from "bun:test"
import { mockGuard } from "../../mocks/auth-guard"
import { mockDbClient } from "../../mocks/db-client"
import { mockStorage } from "../../mocks/storage"

interface QueryCall {
  text: string
  params: unknown[] | null
}

interface State {
  contentsRow: Record<string, unknown> | null
  hidden: Record<string, unknown>[]
  uploadCalls: { prefix: string; fileName: string }[]
  uploadError: Error | null
  queryCalls: QueryCall[]
}

const state: State = {
  contentsRow: null,
  hidden: [],
  uploadCalls: [],
  uploadError: null,
  queryCalls: [],
}

mockDbClient({
  query: async (text: string, params?: unknown[]) => {
    state.queryCalls.push({ text, params: params ?? null })
    if (text.includes("UPDATE orders")) {
      expect(text).toBe(
        "UPDATE orders SET hidden = hidden || $2::jsonb WHERE id = $1",
      )
      state.hidden.push(...JSON.parse(params?.[1] as string))
    }
    return { rows: [] }
  },
  queryOne: async (text: string) => {
    if (text.includes("FROM contents")) {
      return state.contentsRow
    }
    return null
  },
})

mockStorage({
  upload: async (prefix: string, fileName: string) => {
    state.uploadCalls.push({ prefix, fileName })
    if (state.uploadError) {
      throw state.uploadError
    }
    return {
      key: `${prefix}/${fileName}`,
      url: `http://localhost:9000/signage-contents/${prefix}/${fileName}`,
    }
  },
})

mockGuard()

const { postContent } = await import("../../../src/services/upload")

function reset() {
  state.contentsRow = null
  state.hidden = []
  state.uploadCalls = []
  state.uploadError = null
  state.queryCalls = []
}

function orderUpdates() {
  return state.queryCalls.filter((call) => call.text.includes("UPDATE orders"))
}

describe("postContent", () => {
  test("returns early when content has no name", async () => {
    reset()
    await postContent("doc-1", {} as File, "image", 0)
    expect(orderUpdates()).toHaveLength(0)
    expect(state.uploadCalls).toHaveLength(0)
  })

  test("returns early when contents not found", async () => {
    reset()
    state.contentsRow = null
    await postContent("doc-1", { name: "test.png" } as File, "image", 0)
    expect(orderUpdates()).toHaveLength(0)
  })

  test("returns early on upload error", async () => {
    reset()
    state.contentsRow = { area_id: "0" }
    state.uploadError = new Error("fail")
    await postContent("doc-1", { name: "test.png" } as File, "image", 0)
    expect(orderUpdates()).toHaveLength(0)
  })

  test("uploads file and appends to hidden", async () => {
    reset()
    state.contentsRow = { area_id: "0" }
    state.hidden = [{ fileName: "old.png" }]
    await postContent("doc-1", { name: "new.png" } as File, "image", 5000)
    expect(state.uploadCalls).toEqual([{ prefix: "0", fileName: "new.png" }])
    const updates = orderUpdates()
    expect(updates).toHaveLength(1)
    expect(updates[0].params?.[0]).toBe("doc-1")
    expect(state.hidden).toHaveLength(2)
    expect(state.hidden[1]).toEqual({
      fileName: "new.png",
      path: "http://localhost:9000/signage-contents/0/new.png",
      type: "image",
      viewTime: 5000,
    })
  })

  test("concurrent uploads append independently without replacing earlier items", async () => {
    reset()
    state.contentsRow = { area_id: "0" }
    state.hidden = [{ fileName: "old.png" }]
    await Promise.all([
      postContent("doc-1", { name: "one.png" } as File, "image", 0),
      postContent("doc-1", { name: "two.png" } as File, "image", 0),
    ])
    expect(orderUpdates()).toHaveLength(2)
    expect(state.hidden.map((item) => item.fileName).sort()).toEqual([
      "old.png",
      "one.png",
      "two.png",
    ])
  })

  test("uses default viewTime of 2000 when duration is 0", async () => {
    reset()
    state.contentsRow = { area_id: "1" }
    await postContent("doc-1", { name: "vid.mp4" } as File, "video", 0)
    expect(state.hidden[0].viewTime).toBe(2000)
  })
})
