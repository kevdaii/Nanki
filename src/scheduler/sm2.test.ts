import { describe, expect, test } from 'vitest'
import type { Card } from '../types'
import { schedule } from './sm2'

// Fester Zeitpunkt, damit die Tests bei jedem Lauf gleich sind
const now = new Date('2026-11-27T10:00:00')

// Erzeugt eine Karte mit Standardwerten.
// Mit "overrides" kann man einzelne Felder überschreiben.
function makeCard(overrides: Partial<Card> = {}): Card {
    return {
        id: 'c1',
        noteId: 'n1',
        deckId: 'd1',
        state: 'new',
        due: now,
        stability: 0,
        difficulty: 0,
        reps: 0,
        lapses: 0,
        lastReview: null,
        ease: 2.5,
        ...overrides,
    }
}

// Eine Karte, die schon im Review ist:
// zuletzt vor 10 Tagen gelernt, heute fällig → bisheriger Abstand = 10 Tage
const reviewCard = makeCard({
    state: 'review',
    reps: 3,
    lastReview: new Date('2026-11-17T10:00:00'),
    due: now,
})

describe('neue Karte', () => {
    test('Again → in 10 Minuten fällig, State learning', () => {
        const result = schedule(makeCard(), 1, now)

        expect(result.due).toEqual(new Date('2026-11-27T10:10:00'))
        expect(result.state).toBe('learning')
        expect(result.lapses).toBe(0) // war nie im Review, also kein "Vergessen"
        expect(result.ease).toBeCloseTo(2.3)
    })

    test('Hard → in 1 Tag fällig', () => {
        const result = schedule(makeCard(), 2, now)

        expect(result.due).toEqual(new Date('2026-11-28T10:00:00'))
        expect(result.state).toBe('review')
        expect(result.ease).toBeCloseTo(2.35)
    })

    test('Good → in 1 Tag fällig', () => {
        const result = schedule(makeCard(), 3, now)

        expect(result.due).toEqual(new Date('2026-11-28T10:00:00'))
        expect(result.state).toBe('review')
        expect(result.ease).toBeCloseTo(2.5)
    })

    test('Easy → in 4 Tagen fällig', () => {
        const result = schedule(makeCard(), 4, now)

        expect(result.due).toEqual(new Date('2026-12-01T10:00:00'))
        expect(result.state).toBe('review')
        expect(result.ease).toBeCloseTo(2.65)
    })
})

describe('Karte im Review (Abstand 10 Tage, Ease 2.5)', () => {
    test('Again → relearning, lapses + 1, in 10 Minuten fällig', () => {
        const result = schedule(reviewCard, 1, now)

        expect(result.due).toEqual(new Date('2026-11-27T10:10:00'))
        expect(result.state).toBe('relearning')
        expect(result.lapses).toBe(1)
        expect(result.ease).toBeCloseTo(2.3)
    })

    test('Hard → 10 × 1.2 = 12 Tage', () => {
        const result = schedule(reviewCard, 2, now)

        expect(result.due).toEqual(new Date('2026-12-09T10:00:00'))
    })

    test('Good → 10 × 2.5 = 25 Tage', () => {
        const result = schedule(reviewCard, 3, now)

        expect(result.due).toEqual(new Date('2026-12-22T10:00:00'))
    })

    test('Easy → 10 × 2.5 × 1.3 = 32.5 → gerundet 33 Tage', () => {
        const result = schedule(reviewCard, 4, now)

        // Gerechnet wird mit dem ALTEN Ease (2.5), erst danach steigt er auf 2.65
        expect(result.due).toEqual(new Date('2026-12-30T10:00:00'))
        expect(result.ease).toBeCloseTo(2.65)
    })
})

describe('allgemeine Regeln', () => {
    test('reps steigt und lastReview wird auf now gesetzt', () => {
        const result = schedule(reviewCard, 3, now)

        expect(result.reps).toBe(4)
        expect(result.lastReview).toEqual(now)
    })

    test('Ease fällt nie unter 1.3', () => {
        const hardCard = makeCard({ ...reviewCard, ease: 1.3 })

        expect(schedule(hardCard, 2, now).ease).toBeCloseTo(1.3) // Hard: 1.3 − 0.15
        expect(schedule(hardCard, 1, now).ease).toBeCloseTo(1.3) // Again: 1.3 − 0.2
    })

    test('Abstand ist mindestens 1 Tag', () => {
        // Abstand 1 Tag × 1.2 = 1.2 → gerundet 1 (nicht 0!)
        const card = makeCard({
            state: 'review',
            lastReview: new Date('2026-11-26T10:00:00'),
            due: now,
        })

        const result = schedule(card, 2, now)

        expect(result.due).toEqual(new Date('2026-11-28T10:00:00'))
    })

    test('die ursprüngliche Karte wird nicht verändert', () => {
        const before = { ...reviewCard }

        schedule(reviewCard, 3, now)

        expect(reviewCard).toEqual(before)
    })
})