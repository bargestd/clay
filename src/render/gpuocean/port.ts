/** The ocean's own near plane while the eye is by the water (m; Quality.surf): the glass one looks through, and where the waves cut it is
 *  the waterline (host.ts render, composite.ts uPort). */
export const PORT = 0.4;
/** How far over the water's mean level the eye still counts as by it (m): vendor/shaders/ocean.wgsl EYE_NEAR is the same number, for what
 *  the frame's alpha says of a pixel is read by it. */
export const EYE_NEAR = 0.95;
