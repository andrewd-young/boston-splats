// The scene's sole directional light is the last punctual light processed
// by Three's Lambert shader. Its color already includes shadow visibility.
#if NUM_DIR_LIGHTS == 1
  float underside=max(0.,-inverseTransformDirection(normal,viewMatrix).y);
  // Broad skylight reaches the far face even when a building hides the sun.
  reflectedLight.indirectDiffuse*=1.+vec3(.82,.59,.38)*underside;
  float back=max(0.,-dot(normal,directLight.direction));
  float forward=max(0.,-dot(geometryViewDir,directLight.direction));
  float rim=forward*forward;
  float scatter=back*(.72+1.24*rim*rim);
  #ifdef TWIG_DETAIL
    // Woody stems and the pale central rib transmit less than the blade.
    scatter*=smoothstep(.08,.27,detail.r)*(1.-.58*smoothstep(.8,.94,detail.r));
  #endif
  reflectedLight.directDiffuse+=diffuseColor.rgb*directLight.color*
    vec3(.39,.285,.09)*scatter;
#endif
