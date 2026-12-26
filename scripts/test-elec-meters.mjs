import assert from 'node:assert/strict'
import {
  MAX_ELEC_METERS,
  calcElecUsedRatio,
  formatHeroElecSummary,
  getActiveElecMeter,
  hydrateElecMetersState,
  inferElecMeterKind,
  inferElecMeterLabel,
  isLowElec,
  mergeMeterRefreshResults,
  meterIdForRoom,
  removeElecMeter,
  renameElecMeter,
  selectElecMeter,
  upsertElecMeter,
} from '../src/utils/elecMeters.ts'

const acRoom = {
  xiaoqu: '1',
  xiaoquName: '湖北工程学院',
  loudong: '101',
  loudongName: '同大1栋空调',
  room: '0101',
  roomName: '0101',
}

const lightRoom = {
  xiaoqu: '1',
  xiaoquName: '湖北工程学院',
  loudong: '102',
  loudongName: '同大1栋照明',
  room: '0101',
  roomName: '0101',
}

const zhixingRoom = {
  xiaoqu: '2',
  xiaoquName: '知行公寓',
  loudong: '101',
  loudongName: '知行1栋',
  room: '302',
  roomName: '302',
}

let passed = 0
function test(name, fn) {
  fn()
  passed += 1
}

// 1. Auto-inference of meter kind & labels
test('infers ac / light / general labels accurately', () => {
  assert.equal(inferElecMeterKind(acRoom), 'ac')
  assert.equal(inferElecMeterLabel(acRoom), '空调')
  assert.equal(inferElecMeterKind(lightRoom), 'light')
  assert.equal(inferElecMeterLabel(lightRoom), '照明')
  assert.equal(inferElecMeterKind(zhixingRoom), 'general')
  assert.equal(inferElecMeterLabel(zhixingRoom), '302')
  // Strips control chars & enforces 12-char cap
  assert.equal(inferElecMeterLabel(acRoom, '  \u0000空调主表123456789  '), '空调主表12345678')
})

// 2. Legacy single-room migration & BOM / corrupt JSON resilience
test('migrates legacy single room and survives BOM / corrupt payloads', () => {
  const migrated = hydrateElecMetersState(null, `\uFEFF${JSON.stringify(acRoom)}`)
  assert.equal(migrated.meters.length, 1)
  assert.equal(migrated.activeId, meterIdForRoom(acRoom))
  assert.equal(migrated.meters[0].label, '空调')

  // Corrupt meters JSON falls back to valid legacy room
  const recovered = hydrateElecMetersState('{broken-json', JSON.stringify(lightRoom))
  assert.equal(recovered.meters.length, 1)
  assert.equal(recovered.meters[0].label, '照明')

  // Both empty / corrupt / primitive / whitespace-only -> empty safe state
  for (const bad of [null, '', '   ', 'null', '[]', '123', '"str"', '{"meters":[null,{}]}']) {
    const res = hydrateElecMetersState(bad, bad)
    assert.deepEqual(res, { meters: [], activeId: '' })
  }

  // Invalid activeId falls back to first valid meter; duplicate IDs deduped
  const dupPayload = JSON.stringify({
    activeId: 'non-existent',
    meters: [acRoom, acRoom, lightRoom],
  })
  const deduped = hydrateElecMetersState(dupPayload, null)
  assert.equal(deduped.meters.length, 2)
  assert.equal(deduped.activeId, meterIdForRoom(acRoom))
})

// 3. Upsert add / replace / dedupe / invalid / cap enforcement
test('handles dual-meter add, dedupe, replace, invalid, and max cap', () => {
  let state = { meters: [], activeId: '' }

  // Invalid whitespace-only room rejected
  const badRes = upsertElecMeter(state, { ...acRoom, room: '   ' }, 'add')
  assert.equal(badRes.status, 'invalid')
  assert.equal(badRes.state.meters.length, 0)

  // Add AC meter
  const r1 = upsertElecMeter(state, acRoom, 'add', { now: 1000 })
  assert.equal(r1.status, 'added')
  state = r1.state
  assert.equal(state.meters.length, 1)

  // Add Light meter -> both exist simultaneously
  const r2 = upsertElecMeter(state, lightRoom, 'add', { now: 2000 })
  assert.equal(r2.status, 'added')
  state = r2.state
  assert.equal(state.meters.length, 2)
  assert.equal(state.activeId, meterIdForRoom(lightRoom))

  // Adding AC again deduplicates and focuses it, preserving addedAt
  const r3 = upsertElecMeter(state, acRoom, 'add', { now: 3000 })
  assert.equal(r3.status, 'updated')
  state = r3.state
  assert.equal(state.meters.length, 2)
  assert.equal(state.activeId, meterIdForRoom(acRoom))
  assert.equal(getActiveElecMeter(state)?.addedAt, 1000)

  // Replace active (AC) with Zhixing room
  const r4 = upsertElecMeter(state, zhixingRoom, 'replace', { now: 4000 })
  assert.equal(r4.status, 'replaced')
  state = r4.state
  assert.equal(state.meters.length, 2)
  assert.equal(state.activeId, meterIdForRoom(zhixingRoom))

  // Enforce MAX_ELEC_METERS cap
  for (let i = 0; i < MAX_ELEC_METERS + 3; i++) {
    const res = upsertElecMeter(
      state,
      { ...zhixingRoom, room: `R${i}`, roomName: `R${i}` },
      'add',
    )
    if (state.meters.length < MAX_ELEC_METERS) {
      assert.equal(res.status, 'added')
      state = res.state
    } else {
      assert.equal(res.status, 'limit')
      assert.equal(res.meter, null)
    }
  }
  assert.equal(state.meters.length, MAX_ELEC_METERS)
})

// 4. Selection, renaming, removing active / last meter
test('supports select, rename, remove active, and remove last meter cleanly', () => {
  let state = hydrateElecMetersState(
    JSON.stringify({ meters: [acRoom, lightRoom], activeId: meterIdForRoom(acRoom) }),
    null,
  )
  const acId = meterIdForRoom(acRoom)
  const lightId = meterIdForRoom(lightRoom)

  // Select non-existent id is a no-op
  assert.equal(selectElecMeter(state, 'missing'), state)

  // Select light meter
  state = selectElecMeter(state, lightId)
  assert.equal(state.activeId, lightId)

  // Rename light meter
  state = renameElecMeter(state, lightId, '寝室照明')
  assert.equal(getActiveElecMeter(state)?.label, '寝室照明')

  // Remove active meter promotes remaining meter
  state = removeElecMeter(state, lightId)
  assert.equal(state.meters.length, 1)
  assert.equal(state.activeId, acId)

  // Remove last meter resets cleanly to empty
  state = removeElecMeter(state, acId)
  assert.deepEqual(state, { meters: [], activeId: '' })
})

// 5. Adversarial partial-failure merge & in-flight delete race protection
test('merges partial failures without wiping good data or resurrecting removed meters', () => {
  const state = hydrateElecMetersState(
    JSON.stringify({ meters: [acRoom, lightRoom], activeId: meterIdForRoom(acRoom) }),
    null,
  )
  const acId = meterIdForRoom(acRoom)
  const lightId = meterIdForRoom(lightRoom)
  const ghostId = meterIdForRoom(zhixingRoom)

  const prevData = {
    [acId]: { surplus: 100, totalAmp: 5000, usedAmp: 4900, updatedAt: 10 },
    [lightId]: { surplus: 35.5, totalAmp: 1000, usedAmp: 964.5, updatedAt: 10 },
    [ghostId]: { surplus: 99, totalAmp: 200, usedAmp: 101, updatedAt: 10 },
  }

  // AC succeeds, Light fails with network timeout, Ghost arrives after deletion
  const merged = mergeMeterRefreshResults(
    state.meters,
    prevData,
    { [acId]: '旧报错' },
    [
      { id: acId, data: { surplus: 143.5, totalAmp: 2000, usedAmp: 1856.5, updatedAt: 20 } },
      { id: lightId, error: '请求超时' },
      { id: ghostId, data: { surplus: 12, totalAmp: 100, usedAmp: 88, updatedAt: 20 } },
    ],
  )

  // AC updated & old error cleared
  assert.equal(merged.dataById[acId].surplus, 143.5)
  assert.equal(merged.errorsById[acId], undefined)

  // Light preserved stale reading & recorded error
  assert.equal(merged.dataById[lightId].surplus, 35.5)
  assert.equal(merged.errorsById[lightId], '请求超时')

  // Deleted ghost meter is NOT resurrected
  assert.equal(merged.dataById[ghostId], undefined)
  assert.equal(merged.errorsById[ghostId], undefined)
})

// 6. Ratio / low-balance / hero summary edge cases (NaN, Infinity, 0, negative)
test('handles NaN, Infinity, zero, and multi-meter hero formatting safely', () => {
  assert.equal(calcElecUsedRatio(null), 0)
  assert.equal(calcElecUsedRatio({ surplus: 10, totalAmp: 0, usedAmp: 50, updatedAt: 1 }), 0)
  assert.equal(calcElecUsedRatio({ surplus: 10, totalAmp: 100, usedAmp: 250, updatedAt: 1 }), 1)
  assert.equal(calcElecUsedRatio({ surplus: 10, totalAmp: Number.NaN, usedAmp: 10, updatedAt: 1 }), 0)

  assert.equal(isLowElec(null), false)
  assert.equal(isLowElec({ surplus: Number.NaN, totalAmp: 100, usedAmp: 90, updatedAt: 1 }), false)
  assert.equal(isLowElec({ surplus: 19.99, totalAmp: 100, usedAmp: 80.01, updatedAt: 1 }), true)
  assert.equal(isLowElec({ surplus: 20, totalAmp: 100, usedAmp: 80, updatedAt: 1 }), false)

  const state = hydrateElecMetersState(
    JSON.stringify({ meters: [acRoom, lightRoom] }),
    null,
  )
  const acId = meterIdForRoom(acRoom)
  const lightId = meterIdForRoom(lightRoom)
  assert.equal(formatHeroElecSummary(state.meters, {}, false), '未登录')
  assert.equal(formatHeroElecSummary([], {}, true), '未选房间')
  assert.equal(
    formatHeroElecSummary(
      state.meters,
      {
        [acId]: { surplus: 143.5, totalAmp: 2000, usedAmp: 1856.5, updatedAt: 1 },
        [lightId]: { surplus: 42.1, totalAmp: 1200, usedAmp: 1157.9, updatedAt: 1 },
      },
      true,
    ),
    '空调 144 · 照明 42',
  )
})

console.log(`[PASS] elecMeters adversarial suite: ${passed}/${passed} groups passed`)
