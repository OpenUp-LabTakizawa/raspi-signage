import { afterAll, afterEach, expect, spyOn, test } from "bun:test"
import {
  type ListObjectsV2Command,
  type PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import { S3Storage } from "@/src/storage/s3"

const storage = new S3Storage({
  endpoint: "http://127.0.0.1:9000",
  region: "us-east-1",
  accessKeyId: "test",
  secretAccessKey: "test",
  bucket: "signage",
})
const send = spyOn(S3Client.prototype, "send")
const fileName = "案内 #1? 100%.png"
const key = `area/${fileName}`
const url =
  "http://127.0.0.1:9000/signage/area/%E6%A1%88%E5%86%85%20%231%3F%20100%25.png"

afterEach(() => send.mockClear())
afterAll(() => send.mockRestore())

test("uploads the original object key and returns an encoded public URL", async () => {
  send.mockResolvedValueOnce({} as never)
  const result = await storage.upload("area", fileName, new Uint8Array([0]))
  const command = send.mock.calls[0][0] as PutObjectCommand
  expect(command.input.Key).toBe(key)
  expect(result).toEqual({ key, url })
})

test("listed objects use the same public URL encoding", async () => {
  send.mockResolvedValueOnce({ Contents: [{ Key: key }] } as never)
  const result = await storage.list("area")
  const command = send.mock.calls[0][0] as ListObjectsV2Command
  expect(command.input.Prefix).toBe("area/")
  expect(result).toEqual([{ key, url }])
})
