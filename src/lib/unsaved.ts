// Pages with unsaved input register here so an app update never throws away typing.
const dirty = new Set<string>()

export const setUnsaved = (key: string, on: boolean) => (on ? dirty.add(key) : dirty.delete(key))
export const hasUnsaved = () => dirty.size > 0
