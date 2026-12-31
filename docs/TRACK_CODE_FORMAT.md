# PolyTrackBE1 track codes

A track that uses no new blocks still exports as a normal `PolyTrack2...` code with its normal track id, so it works everywhere stock codes work. A track with at least one new block exports as `PolyTrackBE1...`. Stock PolyTrack rejects those as an invalid code.

## Layout

`PolyTrackBE1` + base62( zlib( base62( zlib( metadata + body ) ) ) )

The base62 packing and both zlib layers are the same as PolyTrack2.

**Metadata** (same as PolyTrack2)

| Bytes | Meaning |
|---|---|
| 1 + n | name length, UTF-8 name |
| 1 + n | author length, UTF-8 author (length 0 = none) |
| 1 [+ 4] | 0 = no date, 1 = u32 LE unix seconds follows |

**Body**

| Bytes | Meaning |
|---|---|
| 1 | environment: 0 Summer, 1 Winter, 2 Desert |
| 1 | sun direction, 0-179 |
| 12 | min x, y, z as i32 LE |
| 1 | byte widths: x in bits 0-1, y in bits 2-3, z in bits 4-5; bit 6 (64): every position (and the minimum) is in half steps. **Bit 6 new in BE1**; bit 7 (128): the track is drawn at night (any format; readers that don't know it ignore it). The track id is worked out with bit 7 clear, so day and night share a board |
| 2 | catalogue version, u16 LE. **New in BE1** |

Then one group per part type, until the end of the data:

| Bytes | Meaning |
|---|---|
| 2 | part id, u16 LE. **One byte in PolyTrack2** |
| 4 | part count, u32 LE |

And for each part in the group:

| Bytes | Meaning |
|---|---|
| x, y, z widths | position minus the minimum, unsigned LE (in half steps when bit 6 is set: divide by 2) |
| 1 | rotation in bits 0-1, rotation axis in bits 2-4; bit 5 (32): the part is turned a further 45 degrees (`TM.HALF_TURN`, rotation 0.5, 1.5, 2.5 or 3.5). **Bit 5 new in BE1** |
| 1 | colour |
| 2 | checkpoint order, u16 LE. Only for checkpoint parts |
| 4 | start order, u32 LE. Only for start parts |

Half steps come from the editor's fine grid, for any part (`TM.fineOk`). The physics engine only takes whole numbers, so a stock part or gate on a half step reaches it the way one turned by an eighth does (below), and a track with one is always written as a BE1 code. A track with every part on whole steps never sets bit 6, so it writes the same bytes as before.

A part with bit 5 set is turned by `rotation` quarter turns and then one eighth turn more about its own up axis: the matrix is `rotations[axis][rotation] x R_Y(+45)` on axes 0, 2 and 4 and `R_Y(-45)` on axes 1, 3 and 5 (`TM.rotM`, `TM.quat`), so turning on by 45 degrees always lands on the next quarter turn. Any track with such a part is written as a BE1 code. The physics engine only knows quarter turns, so these parts reach it differently: their shapes go into the terrain mesh, a checkpoint is sent as proxy part 254 whose trigger box can never be reached (the engine still counts its order, so the finish waits for it), a finish or start is not sent at all, and `tm_runtime.js` gateStep tests the car against the turned trigger boxes after each physics step and writes what the engine would (the checkpoint count, the respawn point, the finish frame). A track with no part turned 45 degrees takes none of these paths.

Part ids 0-189 are stock. New blocks start at 1000. Part ids are permanent: `tools/blocks/ids.json` only ever gets new entries.

## GPS triggers after the track

A track with GPS triggers (`tm_gps.js`) has them behind the outer zlib stream, before the last base62 step, in every kind of code (`PolyTrack2`, `PolyTrackBE1`, `~BE1` and the stock save string). The outer stream ends with its checksum, so a reader that doesn't know the block, PolyTrack itself included, stops there and loads the same track. The block isn't part of the track id. Without a GPS nothing is added.

| Bytes | Meaning |
|---|---|
| 1 | 0 |
| 1 | version, 1 |
| 1 | number of runs, then each run: length as u32 LE, and the run |
| 1 | number of clips, then each clip (below) |
| 4 | length of all of the above, u32 LE |
| 3 | `GPS` |

A clip:

| Bytes | Meaning |
|---|---|
| 1 | which run it shows |
| varint, varint | the part of the run it shows, from and to, in ms of the run |
| 1 | camera in bits 0-1 (0 behind the car, 1 cockpit), 4: a respawn ends it, 8: leaving the trigger ends it, 16: once per run |
| 1 | number of trigger boxes, then each one: x, y, z of its low corner as i16 LE, then its width, height and length as one byte each, all in tiles (5 units) |

A run is a raw deflate stream of the car's recorded positions, thinned to the points a curve through them needs (`pack` and `unpack` in `tm_gps.js`). It is played as recorded and not driven again by the physics, so a later physics change or an edit of the track can't make it crash.

## Supporting these codes on another site

A site needs these files from the repository root, plus the same patches to its own bundles (`tools/patch.js` lists each one):

- `tm_parts.js`: the part table (ids, tiles, trigger boxes, colours)
- `tm_runtime.js`: reads BE1 codes, loads geometry, handles physics and effects
- `models/tm_blocks.bin`: the geometry

To read a code, call `TM.fromExport(code, ctx)`, where `ctx` provides `pako`, `fromBase62`, `create(environment, sun)`, and the valid environment, part id, axis and colour tables plus the checkpoint and start part lists. The `tmCtx` block in `tools/patch.js` is a working example.

To replay runs identically, a site must use the same physics changes: new-block triangles appended to the terrain mesh in part order, and gates sent through the proxy ids listed in `tm_parts.js`.

The save string (the form used for track ids and the physics worker) is the same data with the prefix `~BE1` and no metadata.
