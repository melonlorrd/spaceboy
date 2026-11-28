import assert from 'node:assert/strict';
import {test} from 'node:test';

import {testGame} from '../testing.js';
import {shadowOf, starlight} from './light.js';
import {AU} from './navigation.js';

/** The home star alone, with one planet placed where a test wants it. */
function homeStar() {
    const game = testGame();
    const sun = game.bodies.find((b) => b.name === 'SOL PRIME');
    const terra = game.bodies.find((b) => b.name === 'TERRA NOVA');
    assert.ok(sun && terra);
    game.bodies = [sun];
    return {game, sun, terra};
}

test('starlight is 1 at the home planet and falls as the inverse square', async (t) => {
    const cases = [
        ['one AU', AU, 1],
        ['half an AU', AU / 2, 4],
        ['two AU', AU * 2, 0.25],
        ['ten AU', AU * 10, 0.01],
    ];
    for (const [name, dist, want] of cases) {
        await t.test(name, () => {
            const {game, sun} = homeStar();
            const light = starlight(game, sun.x + dist, sun.y);
            assert.ok(Math.abs(light.intensity - want) < want * 1e-9, `${light.intensity}`);
            assert.ok(Math.abs(Math.cos(light.angle) + 1) < 1e-9, 'light comes from the star, to the left');
        });
    }
});

test('starlight with no glowing star is dark and falls from the upper left', () => {
    const {game, sun} = homeStar();
    game.bodies = [{...sun, subtype: 'pulsar', heatRadius: 0}];
    const light = starlight(game, 0, 0);
    assert.equal(light.intensity, 0);
    assert.equal(light.flux, 0);
    assert.equal(light.angle, (-3 * Math.PI) / 4);
});

test('a planet casts a shadow behind it, soft at the edge', async (t) => {
    const cases = [
        ['straight behind', 0, 1],
        ['just inside the edge', 0.85, 1],
        ['on the edge', 1, 0.5],
        ['just outside', 1.2, 0],
        ['well clear', 3, 0],
    ];
    for (const [name, offset, want] of cases) {
        await t.test(name, () => {
            const {game, sun, terra} = homeStar();
            Object.assign(terra, {x: sun.x + AU, y: sun.y});
            game.bodies.push(terra);
            // The line from the star to a point 1.6 AU out passes the planet, 1 AU out, at 5/8 of the point's offset.
            const shadow = shadowOf(game, sun, sun.x + AU * 1.6, sun.y + offset * terra.radius * 1.6, null);
            assert.ok(Math.abs(shadow - want) < 0.05, `${shadow}`);
        });
    }
});

test('a planet does not shadow points in front of it, or itself', () => {
    const {game, sun, terra} = homeStar();
    Object.assign(terra, {x: sun.x + AU, y: sun.y});
    game.bodies.push(terra);
    assert.equal(shadowOf(game, sun, sun.x + AU / 2, sun.y, null), 0, 'between the star and the planet');
    assert.equal(shadowOf(game, sun, terra.x, terra.y, null), 0, 'at the planet itself');
    assert.equal(shadowOf(game, sun, sun.x + AU * 1.6, sun.y, terra), 0, 'ignored body');
    assert.equal(starlight(game, sun.x + AU * 1.6, sun.y).intensity, 0, 'no light reaches the shadow');
});

test('starlight keeps the two brightest stars apart, brightest first', () => {
    const game = testGame();
    const sun = game.bodies.find((b) => b.name === 'SOL PRIME');
    assert.ok(sun);
    const near = {...sun, name: 'NEAR', x: 0, y: 0};
    const far = {...sun, name: 'FAR', x: 2000, y: 0, temperature: 3000};
    const faint = {...sun, name: 'FAINT', x: -5000, y: 0, temperature: 3000};
    game.bodies = [far, faint, near];
    const light = starlight(game, 500, 0);
    assert.deepEqual(
        light.sources.map((s) => s.kelvin),
        [5772, 3000],
    );
    assert.ok(light.sources[0].intensity > light.sources[1].intensity);
    assert.ok(Math.abs(light.angle - Math.PI) < 1e-9, 'towards the brightest');
    assert.ok(light.intensity > light.sources[0].intensity + light.sources[1].intensity, 'the total counts every star');
});
