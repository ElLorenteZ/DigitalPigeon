// A folder of saved requests as the stores pass it around (ADR 0004): one shape for the saved-request store and the
// call store's search, so neither imports the other (code review CR8).
export interface Folder {
  id: string;
  name: string;
}
