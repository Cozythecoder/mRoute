import type { FetchOptions } from 'ofetch'
import type { NitroFetchRequest } from 'nitropack/types'

declare module 'nitropack/types' {
  interface $Fetch<DefaultT = unknown, DefaultR extends NitroFetchRequest = NitroFetchRequest> {
    <T = DefaultT>(request: string, opts?: FetchOptions): Promise<T>
  }
}

export {}
