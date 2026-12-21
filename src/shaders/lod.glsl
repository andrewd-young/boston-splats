// Complementary screen-door masks. The same pixel chooses the same side
// on all overlapping surfaces. No time seed, blending or depth sorting.
float farWeight=smoothstep(lodRange.x,lodRange.y,length(lodOffset));
float threshold=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
if ((threshold < farWeight) != farLayer) discard;
