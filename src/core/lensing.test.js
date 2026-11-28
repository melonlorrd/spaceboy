import assert from 'node:assert/strict';
import {test} from 'node:test';

import {LENS_DISTANCE, lensImages} from './lensing.js';

const RS = 20;
const EINSTEIN = Math.sqrt(2 * RS * LENS_DISTANCE);
const POINT_MASS = {x: 0, y: 0, hide: 2.598 * RS, deflection: (/** @type {number} */ b) => (2 * RS) / b};

test('with no lens nearby a star is seen where it is', () => {
    assert.deepEqual(lensImages([], 300, 400, 1), [{x: 300, y: 400, tangential: 1, radial: 1, angle: 0}]);
});

test('a point lens forms images at theta = (beta +- sqrt(beta^2 + 4 thetaE^2)) / 2 on opposite sides', async (t) => {
    for (const beta of [5, 60, 200, 400]) {
        await t.test(`beta = ${beta}`, () => {
            const images = lensImages([POINT_MASS], beta, 0, 1);
            const root = Math.sqrt(beta * beta + 4 * EINSTEIN * EINSTEIN);
            const outer = (beta + root) / 2;
            const inner = (root - beta) / 2;
            assert.ok(Math.abs(images[0].x - outer) < 1e-6, `outer at ${images[0].x}, want ${outer}`);
            assert.ok(Math.abs(images[0].tangential - outer / beta) < 1e-6);
            assert.ok(Math.abs(images[0].radial - 1 / (1 + (EINSTEIN / outer) ** 2)) < 1e-3);
            if (images.length > 1) {
                assert.ok(Math.abs(images[1].x + inner) < 1e-6, `inner at ${images[1].x}, want ${-inner}`);
            }
        });
    }
});

test('a star right behind the lens becomes a ring at the Einstein radius', () => {
    const images = lensImages([POINT_MASS], 0.001, 0, 1);
    assert.equal(images.length, 2);
    for (const image of images) {
        assert.ok(Math.abs(Math.abs(image.x) - EINSTEIN) < 0.01);
        assert.ok(image.tangential > 100, 'smeared into an arc');
    }
});

test('images inside the shadow are not seen, and a faint far counter-image is dropped', async (t) => {
    const cases = [
        ['shadow larger than the Einstein radius hides the counter-image', {...POINT_MASS, hide: EINSTEIN}, 60, 1],
        ['far source keeps only its main image', POINT_MASS, 3000, 1],
        ['near source keeps both', POINT_MASS, 60, 2],
    ];
    for (const [name, lens, beta, count] of cases) {
        await t.test(name, () => {
            assert.equal(lensImages([lens], beta, 0, 1).length, count);
        });
    }
});

test('an Ellis wormhole has its Einstein ring at (D pi b0^2 / 4)^(1/3)', () => {
    const b0 = 36;
    const wormhole = {x: 0, y: 0, hide: b0, deflection: (/** @type {number} */ b) => (Math.PI * b0 * b0) / (4 * b * b)};
    const images = lensImages([wormhole], 0.001, 0, 1);
    const want = Math.cbrt((LENS_DISTANCE * Math.PI * b0 * b0) / 4);
    assert.ok(images.length === 2 && images.every((image) => Math.abs(Math.abs(image.x) - want) < 0.01));
});
