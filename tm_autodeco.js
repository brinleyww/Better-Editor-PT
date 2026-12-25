// Auto deco: decorates the open track around its route, the way a person does in the editor. Page only, loaded after
// tm_assets.js (and runs in Node for tools/autodeco/bench.js and check.js).
//
// What it does, in order:
// 1. Reads the route: the last Test run's driving line when there is one, else a path over the road from the start
//    through every checkpoint to the finish (jumps are bridged in a straight line). Finds the turns, straights, jumps,
//    gates and how high the road runs.
// 2. Keeps the driving clear: nothing goes on the road, in the space over it, one layer under it, or within reach of
//    the driving line (more room in the air). The track's own parts are never moved or removed, and only the panel's
//    "Match road color" (opts.road) gives its road another colour.
// 3. The underbody, always: under every road piece the stock block whose top follows its deck exactly
//    (tools/autodeco/twins.js), filled down to the floor and widened a cell, then sloped back down to the floor all
//    round. Banked turns, the ramps into them, climbing curves, crests and dips have blocks of our own for that (A.fits),
//    with earth sloping away from their high side (ground of our own blocks only: never with stockLand).
//    Road high in the air gets a floating island as its underbody instead. A last pass works on tiles and
//    closes whatever those left open under any part, and bare floor walled in by ground. After a Test run no pass adds
//    anything where the car's body went.
// 4. The land, and one scene for the whole map: tm_autodeco_land.js. Bridges are chosen before step 3, so that no earth
//    is laid under them. What it builds (creatures, buildings, bridges) comes from tm_autodeco_builds.js.
// 5. A last look over the ground: where grass and rock would lie in one plane, the rock turns to grass (settle).
// 6. With opts.road, the colour the road takes to suit all that (roadPaint). Checkpoints keep their yellow banner, unless
//    opts.banner gives them a colour too (bannerPaint).
// With an area (a box of tiles picked with the copy tool's two corners) only what falls inside it is added, builds
// wholly or not at all, and only the last decoration inside it is replaced or removed, so a track can be decorated a
// part at a time, each part in its own theme.
// Every Decorate is a new random layout. Scenery collides like any of our blocks, so a car that leaves the road hits
// the trees and rocks. A decorated track is not bit-for-bit the same to drive: a block touching a deck's underside
// moves the car by millionths of a unit and our blocks share one collision mesh, so an input-only replay recorded on
// the bare track can drift until it misses the finish.
// Everything added is one undo step; "Remove" takes the last decoration away again.
(function () {
  'use strict';
  const root = typeof self != 'undefined' ? self : globalThis;
  root.TM = root.TM || {};

  // ==== engine ======================================================================================================
  // The driving surface of every stock road part, measured from the game's own models: the ways a guard wall shuts, then for
  // each shape its ids and seven letters a point (place, the way it looks, what is shut). See deckShapes.
  const DECKS =
    '0,e7,27r4sg,63,1wcyyo,y6hhc,c6,19knb4,21,beyq1,t0b,37cw,sw9,msbnk,56,t12io,5m9s0,19nuo0,42,1wg6bk,20,72,e0,be5ts,13n4zk,84,9tz40,su8,1r,d4,po8,8l0xs,b9c20,b9c5k,4y,a0dvs,rs4cg,19nuw4,4a,pg8,slk,sm0,t8f,5mo04,5xwjo,5xwkk,8fsw0,8l2io,9u0ow,bez27,o19ts,26nsw0,an,st4,37l0,4u6f4,a0dzs,beyo0,1nry0w,27uc5c,60,8v,ds,e1,e5,pnc,si0,su0,37p2,37r3,mh34,mvb8,mvc4,3l88w,5mbcw,5xibk,5xwjk,8fg8w,8fsw4,8lf5s 0,119,120!8$a8L8(4$a8L8*4$e8L8$8$e8L8%4$i8L8$8$i8L8%4$m8L8&8$m8L8) 1,121,122!4$e8L8U<$i8L8/<$e8L808$e8L8-8$i8L8#8$m8L814$i8L8$4$m8L8& 2!81a8J@H41a8J@F4+e8K>$8+e8K>%4&i8L<$8&i8L<%4$m8L9&8$m8L9) 3!8(a8J0H4(a8J0F4.e8K298.e8K2<42i8L4$82i8L4%44m8L7&84m8L7) 4!4Aa8JA28Aa8JA389e8JA381i8JA349e8JA241i8JA24)m8JAJ8)m8JAV 5!8$e8L8%4$e8L8$4$a8L8*8$a8L8(4$i8L8$4$m8L8&8$i8L8%8$m8L8) 6!8$e8L8%8$a8L8(4$e8L8$4$a8L8*4$i8L8$8$i8L8%4$m8L8&8$m8L8) 7!<$a8L8#8$a8L8#8$e8L8#4$e8L8#4$i8L8#0$i8L8/0$e8L8#4$a8L8#0$a8L8#<$i8L8/<$e8L8#8$m8L818$i8L8#4$m8L86 8!4$m8L8&8$m8L814$i8L8$8$i8L8#4$e8L8$4$a8L8*8$e8L8#<$i8L8/8$a8L8#<$a8L8#<$e8L8# 9!8$m8L8)4$m8L868$i8L8%4$i8L8#8$e8L8%4$e8L8#8$a8L8(0$i8L8/4$a8L8#0$e8L8#0$a8L8# 10!8$a8L8(4$a8L8#0$a8L8#8$e8L8%4$e8L8#8$i8L8%8$m8L8)4$i8L8#0$e8L8#4$m8L8#0$i8L8#0$m8L8# 11!<$a8L8#<$e8L8#<$i8L8/8$a8L8#8$e8L8#8$i8L8#4$a8L8#4$e8L8#0$a8L8#0$e8L8#4$i8L8#8$m8L810$i8L8#4$m8L8#0$m8L8# 12!4$m8L8&8$m8L8#<$m8L8#4$i8L8$8$i8L8#4$e8L8U8$e8L8-<$i8L8#<$e8L80 13!41a8J@281a8J@#<1a8J@#<+e8K>#8+e8K>#4+e8K>$4&i8L<$8&i8L<#<&i8L<#4$m8L9&8$m8L9#<$m8L9# 14!81a8J@341a8J@#01a8J@#0+e8K>#4+e8K>#8+e8K>%8&i8L<%4&i8L<#0&i8L<#8$m8L9)4$m8L9#0$m8L9# 15!4(a8J0F8(a8J0#<(a8J0#<.e8K2#8.e8K2#4.e8K2$42i8L4$82i8L4#<2i8L4#44m8L7&84m8L7#<4m8L7# 16!8(a8J0H4(a8J0#0(a8J0#0.e8K2#4.e8K2#8.e8K2%82i8L4%42i8L4#02i8L4#84m8L7)44m8L7#04m8L7# 17!4Aa8JA28Aa8JA#<Aa8JA#49e8JA289e8JA#<9e8JA#41i8JA281i8JA#4)m8JAJ8)m8JA#<1i8JA#<)m8JA# 18!8Aa8JA389e8JA381i8JA38)m8JAV4Aa8JA#49e8JA#41i8JA#0Aa8JA#09e8JA#4)m8JA#0)m8JA#01i8JA# 23,24,25!<$a8L8#<$e8L8#<$i8L8#<$m8L8#8$a8L8#8$e8L8#8$i8L8#4$a8L8#4$e8L8#0$a8L8#0$e8L8#4$i8L8#8$m8L8#0$i8L8#4$m8L8#0$m8L8# 30!0dm8#;#4dm8#;#8dm8#;#<dm8#;#<_i8%@#8_i8%@#4_i8%@#0_i8%@#<Ve8(D#8Ve8(D#4Ve8(D#0Ve8(D#0Kc8,H#4Kc8,H#8Kc8,H#<Kc8,H#0<`80J#4<`80J#8<`80J#<<`80J#0,_85L#<,_85L#8,_85L#4,_85L# 31!<,_88L#8,_88L#4,_88L#0,_88L# 32!0$m8L;#4$m8L;#8$m8L;#<$m8L;#<*i8J@#8*i8J@#4*i8J@#0*i8J@#<2e8HD#02e8HD#42e8HD#82e8HD#0=c8DH#4=c8DH#8=c8DH#<=c8DH#0L`8@J#4L`8@J#8L`8@J#<L`8@J#0]_8;L#4]_8;L#8]_8;L#<]_8;L# 33!<1a8J@#81a8J@#41a8J@#01a8J@#<+e8K>#8+e8K>#4+e8K>#0+e8K>#<&i8L<#8&i8L<#4&i8L<#0&i8L<#<$m8L9#8$m8L9#4$m8L9#0$m8L9# 34!<(a8J0#8(a8J0#4(a8J0#0(a8J0#<.e8K2#8.e8K2#4.e8K2#0.e8K2#<2i8L4#82i8L4#42i8L4#02i8L4#<4m8L7#84m8L7#44m8L7#04m8L7# 35!0Aa8JA#4Aa8JA#8Aa8JA#<Aa8JA#09e8JA#49e8JA#89e8JA#01i8JA#41i8JA#0)m8JA#4)m8JA#81i8JA#<9e8JA#8)m8JA#<1i8JA#<)m8JA# 36!L$T8L80L$X8L8/H$T8L8-H$X8L8+D$U8L8-D$X8L8#D$]8L85@$X8L80@$]8L8+=$Y8L8.?$`8L87<$]8L8,<$a8L8+9$^8L8.8$a8L8&<$e8L8(8$e8L8#5$e8L8$8$i8L8+4$i8L8$8$m8L814$m8L8& 37!]$D8L80]$H8L8ZX$D8L8-X$H8L85T$E8L8-T$H8L8#T$K8L8IP$E8L8-P$H8L8#P$L8L85L$H8L80L$L8L8+H$I8L8.H$L8L8#H$P8L85D$L8L8.D$P8L8#D$T8L87@$P8L8.@$T8L8#@$X8L8(<$T8L8.<$X8L8#9$X8L8.<$]8L8+8$]8L8&<$a8L8(8$a8L8#5$a8L8$;$e8L8%8$e8L8#5$e8L8$8$i8L8(4$i8L8$8$m8L8)4$m8L8& 38!8AP8J@34AP8J@24:T8K@28:T8K@344X8K?$84X8K?%4/]8K=$8/]8K=%4+a8L<$8+a8L<%4(e8L;$8(e8L;%4%i8L:$8%i8L:%4$m8L9&8$m8L9) 39!8(a8J0H4(a8J0F4/e8K028/e8K0345i8K1985i8K1<4:m8K3$8:m8K3%4>q8L4$8>q8L4%4Bu8L5$8Bu8L5%4Dy8L6$8Dy8L6%4E}8L7&8E}8L7) 41!4$m8L8&8$m8L8)8$i8L8%4$i8L8*8$e8L8%4$e8L8#1$e8L8$7$a8L8%4$a8L8#0$a8L8*4$]8L8)0$]8L8=3$X8L8)0$X8L8;,$X8L8*0$T8L8),$T8L8=)$T8L8i,$P8L8;($P8L8*,$L8L8)($L8L8#$$L8L8$+$H8L8%($H8L8##$H8L8$($D8L8)#$D8L8$($@8L8(#$@8L8* 42!8$m8L8)4$m8L8&4$i8L8$8$i8L8(4$e8L8$8$e8L8#;$e8L8%5$a8L8$8$a8L8#<$a8L8(8$]8L8&<$]8L8+9$X8L8.<$X8L8,@$X8L8(<$T8L8&@$T8L8+C$T8L87@$P8L8,D$P8L8(@$L8L8&D$L8L8#G$L8L8%A$H8L8$D$H8L8#H$H8L8%D$D8L8&H$D8L8%D$@8L8*H$@8L8( 43,123,124!8$e8L8-4$e8L8-4$i8L8#0$i8L8/0$e8L8^<$e8L80<$i8L8/8$i8L8#8$m8L814$m8L86 44,125,126!8$a8L814$a8L860$e8L8?0$i8L8/<$i8L8/<$e8L8?8$m8L818$i8L8#8$e8L8#4$e8L8#4$i8L8#4$m8L86 49!4]cD;H#5MdD?F#87f@FD#8/i@I@#<+i;J@#8*m@J;#57iDF@#3MfF?D#2]eH;D#8Lb@@I#8?d?DG#<%m;L;#3?iGD?#1LiI@@#8]a@;J#0]iJ;@#;3e;GD#43mDH;#;>c;DH#2>lHD;#;]`<;K#;La<@J#0LlJ@<#/]lK;<# 50!.,lL8<#/,iJ8@#2,eH8D#4,cD8H#8,`@8J#;,_<8L# 51!4,cD5H#5;dD1F#8Qf@*D#8Yi@&@#<^i;%@#8_m@%;#5QiD*@#3;fF1D#2,eH5D#8<b@0I#8Id?,G#<cm;#;#3IiG,?#1<iI0@#8,a@5J#0,iJ5@#;Ue;)D#4UmD(;#;Jc;,H#2JlH,;#;,`<5K#;<a<0J#0<lJ0<#/,lK5<# 52!4$e8L8$8$e8L8%8$a8L8(4$a8L8*4$i8L8$8$i8L8%4$m8L8&8$m8L8) 55!0$m8L8#0$i8L8#0$e8L8#/$b8L8#4$m8L8#4$i8L8#3$f8L8#8$m8L8#7$j8L8#;$n8L8# 56!/$l8L8#0$i8L8#0$e8L8#/$b8L8#3$h8L8#3$f8L8# 65!4$e8L8$8$e8L8#<$e8L8#@$e8L8#D$e8L8#H$e8L8%H$a8L8(D$a8L8#@$a8L8#4$a8L8*8$a8L8#<$a8L8#4$i8L8$8$i8L8#<$i8L8#@$i8L8#D$i8L8#H$i8L8%4$m8L8&8$m8L8#<$m8L8#@$m8L8#D$m8L8#H$m8L8) 66!<3m8#8#<3i8#8#<3e8#8#<3a8#8#83m8#8#83i8#8#83e8#8#43m8#8#43i8#8#03m8#8#03i8#8#43e8#8#83a8#8#03e8#8#43a8#8#03a8#8# 67!0$a8L8#4$a8L8#8$a8L8#<$a8L8#0$e8L8#4$e8L8#8$e8L8#0$i8L8#4$i8L8#0$m8L8#4$m8L8#8$i8L8#<$e8L8#8$m8L8#<$i8L8#<$m8L8# 74!H$e8L8%D$e8L8#@$e8L8#<$e8L8#8$e8L8#4$e8L8$4$a8L8*8$a8L8#<$a8L8#@$a8L8#D$a8L8#H$a8L8(4$i8L8$H$i8L8%D$i8L8#@$i8L8#<$i8L8#8$i8L8#4$m8L8&8$m8L8#<$m8L8#@$m8L8#D$m8L8#H$m8L8) 75!0$m8L8#0$i8L8,4$m8L8#4$i8L8#8$m8L8#<$m8L8#8$i8L8#<$i8L8;<$e8L8+8$e8L8#4$e8L8#0$e8L8=<$a8L8#8$a8L8#4$a8L8#0$a8L8# 76!<$e8L8+<$a8L8#8$e8L8#8$a8L8#4$e8L8#0$e8L8=4$a8L8#0$a8L8#<$i8L8;<$m8L8#8$i8L8#8$m8L8#4$i8L8#0$i8L8,4$m8L8#0$m8L8# 77!0$m8L8#0$i8L8,4$m8L8#4$i8L8#8$m8L8#8$i8L8#<$m8L8#<$i8L8#@$m8L8#D$m8L8#H$m8L8#L$m8L8#@$i8L8#D$i8L8#H$i8L8#L$i8L8;L$e8L8+H$e8L8#D$e8L8#@$e8L8#<$e8L8#8$e8L8#4$e8L8#0$e8L8=L$a8L8#H$a8L8#D$a8L8#@$a8L8#<$a8L8#8$a8L8#4$a8L8#0$a8L8# 78!L$a8L8#L$e8L8+H$a8L8#H$e8L8#D$a8L8#D$e8L8#@$a8L8#@$e8L8#<$a8L8#8$a8L8#4$a8L8#0$a8L8#<$e8L8#8$e8L8#4$e8L8#0$e8L8=L$i8L8;L$m8L8#H$i8L8#H$m8L8#D$i8L8#@$i8L8#D$m8L8#<$i8L8#8$i8L8#@$m8L8#4$i8L8#0$i8L8,<$m8L8#8$m8L8#4$m8L8#0$m8L8# 79!1>`GD>#1:bBFB#42aCH<#4,e?J?#8&e=K;#4&i;K=#02e<HC#/>b>DG#8$i:L:#8)a?K:#0)i:K?#;$b;L9#;$e:L9#4$l9L:#1$l9L;# 81!1J`G,>#1NbB*B#4VaC(<#4]e?%?#8be=$;#4bi;$=#0Ve<(C#/Jb>,G#8di:#:#8`a?$:#0`i:$?#;db;#9#;de:#9#4dl9#:#1dl9#;# 82!m$48L80m$88L8Zi$48L8-i$88L85e$48L8-e$88L8#a$58L8-a$88L8#a$;8L8I]$58L8-]$88L8,]$<8L85X$88L80X$<8L8+T$98L8-T$<8L8#T$@8L85P$<8L80P$@8L8+M$=8L8.O$C8L87L$@8L8,L$D8L8+H$A8L8.H$D8L8,D$D8L8.H$H8L8+D$H8L8,D$L8L8+A$H8L8.@$L8L8,C$O8L87=$M8L8.@$P8L8+<$P8L8&@$T8L8(<$T8L8#9$T8L8N<$X8L8+8$X8L8&<$]8L8(8$]8L8,5$]8L8$;$a8L8%8$a8L8#5$a8L8$8$e8L8#4$e8L8$8$i8L8(4$i8L8$8$m8L8)4$m8L8& 83!}$#8L80}$(8L8Zy$#8L8-y$(8L85u$#8L8-u$(8L8#q$$8L8-q$(8L8#q$+8L8Im$$8L8-m$(8L8#m$+8L8Ii$(8L8,i$,8L85e$(8L80e$,8L8+e$/8L87a$)8L8-a$,8L8#a$08L85]$,8L80]$08L8+[$38L87X$-8L8.X$08L8,X$48L85T$08L80T$48L8#T$78L87P$48L8,P$88L8+M$58L8.O$;8L87L$88L8,L$<8L8+I$98L8.H$<8L8,K$?8L87H$@8L8+E$=8L8.G$D8L87D$@8L8,D$D8L8#@$D8L8&D$H8L8(@$H8L8,=$H8L8.C$K8L87@$L8L8+<$L8L8&@$P8L8(<$P8L8#9$P8L8$?$T8L8`<$T8L8+8$T8L8&<$X8L8(8$X8L8,;$]8L8%8$]8L8#5$]8L8$;$a8L8%8$a8L8#5$a8L8$8$e8L8#4$e8L8$8$i8L8(4$i8L8$8$m8L8)4$m8L8& 90!0$m8L;#4$m8L;#8$m8L;#<$m8L;#0*i8J@#4*i8J@#8*i8J@#<*i8J@#02e8HD#42e8HD#82e8HD#<2e8HD#0=c8DH#4=c8DH#8=c8DH#<=c8DH#0L`8@J#4L`8@J#8L`8@J#<L`8@J#0]_8;L#4]_8;L#8]_8;L#<]_8;L# 91!H$e8L8%D$e8L8#@$e8L8#<$e8L8#4$e8L8$8$e8L8#4$a8L8*8$a8L8#<$a8L8#@$a8L8#D$a8L8#H$a8L8(<$i8L8#8$i8L8#4$i8L8$4$m8L8&8$m8L8#@$i8L8#H$i8L8%D$i8L8#H$m8L8)D$m8L8#@$m8L8#<$m8L8# 92!0$m8L8#4$m8L8#4$i8L8#8$i8L8#8$m8L8#<$m8L8#<$i8L8#8$e8L8#<$e8L8#<$a8L8#8$a8L8#4$e8L8#4$a8L8#0$a8L8#0$e8L8#0$i8L8# 93!0$m8L8#4$m8L8#8$m8L8#8$i8L8#<$i8L8#@$i8L8#<$m8L8#D$i8L8#@$m8L8#D$m8L8#H$m8L8#L$m8L8#@$e8L8#D$e8L8#H$i8L8#H$e8L8#L$e8L8#L$i8L8#L$a8L8#H$a8L8#D$a8L8#<$e8L8#@$a8L8#<$a8L8#8$a8L8#8$e8L8#4$a8L8#0$a8L8#4$e8L8#0$e8L8#0$i8L8#4$i8L8# 94!@$]8L8#D$]8L8#D$X8L8#H$X8L8#H$T8L8#L$T8L8#L$P8L8#H$]8L8#L$X8L8#L$]8L8#4$m8L8&8$m8L8#<$m8L8#4$i8L8$8$i8L8#5$e8L8$<$i8L8#8$e8L8#<$e8L8#8$a8L8#<$a8L8#5$a8L8$8$]8L8&<$]8L8#9$X8L8.<$X8L8#<$T8L8.@$P8L8.@$T8L8#@$X8L8#D$P8L8#D$T8L8#H$P8L8#D$L8L8.H$L8L8#L$L8L8#H$I8L8.L$H8L80P$E8L8-P$H8L8#P$L8L8#T$E8L8-T$H8L8#T$L8L8#X$D8L8-X$H8L8#X$L8L8#]$H8L8#]$L8L8#]$D8L80 95!L$X8L8/L$T8L8#L$P8L8#H$X8L8+H$T8L8#H$P8L8#D$X8L8#D$T8L8#D$P8L8#@$T8L8#@$P8L8#D$]8L85@$X8L8#@$]8L8+?$`8L87<$e8L8(<$a8L8+8$a8L8#4$a8L8#0$a8L8#8$e8L8#4$e8L8#8$i8L8+8$m8L814$m8L8#0$m8L8#4$i8L8#0$i8L8#0$e8L8# 96!4$m8L8&8$m8L8#<$m8L8#4$i8L8$8$i8L8#4$e8L8$8$e8L8#<$i8L8#5$a8L8$8$a8L8#5$]8L8$8$]8L8,<$e8L8#8$X8L8&<$a8L8#9$T8L8N<$]8L8#<$X8L8#<$T8L8#<$P8L8&=$M8L8.A$H8L8.@$L8L8,D$H8L8,D$L8L8#H$L8L8#L$L8L8#H$H8L8#D$D8L8.H$D8L8,L$H8L8#H$A8L8.L$D8L8#L$@8L8,M$=8L8.P$<8L80T$98L8-T$<8L8#X$88L80X$<8L8#]$88L8,]$<8L8#a$88L8#a$<8L8#e$<8L8#i$<8L8#m$<8L8#e$88L8#]$58L8-a$58L8-i$88L8#e$48L8-i$48L8-m$88L8#m$48L80 97!]$H8L8/]$D8L8#]$@8L8#X$H8L85X$D8L8#T$K8L8IT$H8L8#X$@8L8#P$L8L85T$D8L8#P$H8L8#T$@8L8#P$D8L8#L$H8L8#P$@8L8#L$D8L8#L$@8L8#H$D8L8#H$H8L8#H$@8L8#D$D8L8#D$@8L8#@$@8L8#L$L8L8+H$L8L8#D$H8L8#@$D8L8#H$P8L85D$L8L8#@$H8L8#D$P8L8#@$L8L8#@$P8L8#D$T8L87@$T8L8#@$X8L8(<$P8L8#<$T8L8#<$X8L8#<$]8L8+8$P8L8#8$T8L8#8$X8L8#4$P8L8#4$T8L8#0$P8L8#<$a8L8(8$]8L8#4$X8L8#0$T8L8#8$a8L8#;$e8L8%4$]8L8#0$X8L8#8$e8L8#4$a8L8#0$]8L8#4$e8L8#0$a8L8#8$i8L8(4$i8L8#0$e8L8#0$i8L8#4$m8L8#0$m8L8#8$m8L81 98!8$m8L;)4$m8L;&8*i8J@<4*i8J@942e8HD282e8HD38=c8DH34=c8DH28L`8@J<4L`8@J94]_8;L@8]_8;L> 99!4$m8L8&8$m8L8)8$i8L8(4$i8L8*;$e8L8%8$e8L8#1$e8L8$4$e8L8#0$a8L8*4$a8L8#8$a8L8#<$a8L8(#$@8L8*($@8L8(#$D8L8$($D8L8)#$H8L8$($H8L8#+$H8L8%$$L8L8$($L8L8#,$L8L8)($P8L8*,$P8L8;)$T8L8i,$T8L8=0$T8L8),$X8L8*0$X8L8;3$X8L8)0$]8L8=4$]8L8;8$]8L8,<$]8L8+9$X8L8.<$X8L8,@$X8L8(<$T8L8&@$T8L8+C$T8L87@$P8L8,D$P8L8(@$L8L8&D$L8L8#G$L8L8%A$H8L8$D$H8L8#H$H8L8%D$D8L8&H$D8L8%D$@8L8*H$@8L8( 100!4$m8L8&8$m8L8)8$i8L8(4$i8L8*4$e8L8#8$e8L8#1$a8L8$4$a8L8#8$a8L8#;$a8L8%0$]8L8*4$]8L8#8$]8L8#<$]8L8(#$08L8*($08L8(#$48L8$($48L8)#$88L8$($88L8#$$<8L8$($<8L8#+$<8L8%$$@8L8$($@8L8#,$@8L8)($D8L8*,$D8L8))$H8L8$,$H8L8#/$H8L8%)$L8L8j,$L8L8=0$L8L8),$P8L8*0$P8L8;3$P8L8%-$T8L8$0$T8L8#3$T8L8)0$X8L8*4$X8L8;8$X8L8,<$X8L8(9$T8L8&<$T8L8#?$T8L8%9$P8L8N<$P8L8,@$P8L8(<$L8L8&@$L8L8+C$L8L8`=$H8L8$@$H8L8#C$H8L8%@$D8L8&D$D8L8(@$@8L8&D$@8L8#G$@8L8%A$<8L8$D$<8L8#G$<8L8%D$88L8#H$88L8%D$48L8&H$48L8%D$08L8*H$08L8( 117!0$e8L8?0$i8L8/<$a8L8#<$e8L8#<$i8L8/8$a8L8#8$e8L8#4$a8L864$e8L8#8$i8L8#4$i8L8#8$m8L814$m8L86 118!<$a8L8#<$e8L8#<$i8L8/8$a8L8#8$e8L8#4$a8L864$e8L8#8$i8L8#0$e8L8?8$m8L814$i8L8#0$i8L8#4$m8L8#0$m8L8# 127!7$h8L8# 128!5$h8L8#7$h8L8# 129!5$f8L8#7$f8L8#5$h8L8#7$h8L8# 134!83m8#8#<3m8#8#<3i8#8# 135!43n8#8#83m8#8#<3m8#8#<3i8#8#=3e8#8# 136!<$i8L8#<$m8L8#8$m8L8# 137!=$e8L8#<$i8L8#<$m8L8#8$m8L8#4$n8L8# 138!4$m8L;&8$m8L;#<$m8L;#4*i8J@98*i8J@#<*i8J@#42e8HD982e8HD#<2e8HD#4=c8DH98=c8DH#<=c8DH#4L`8@J98L`8@J#<L`8@J#4]_8;L@8]_8;L#<]_8;L# 139!8$m8L;)4$m8L;#0$m8L;#8*i8J@<4*i8J@#0*i8J@#82e8HD<02e8HD#42e8HD#8=c8DH<4=c8DH#0=c8DH#8L`8@J<4L`8@J#0L`8@J#8]_8;L>0]_8;L#4]_8;L# 142!0)m8JA#01i8JA#4)m8JA#41i8JA#8)m8JA#<)m8JA#<]_8<L#8]_8<L#4]_8<L#0]_8<L#<La8BI#8La8BI#4La8BI#0La8BI#<:e8HD#8:e8HD#4:e8HD#0:e8HD#<1i8JA#81i8JA# 143!01i8JA#41i8JA#81i8JA#<1i8JA#0)m8JA#4)m8JA#8)m8JA#<)m8JA#0:e8HD#4:e8HD#8:e8HD#<:e8HD#0La8BI#4La8BI#8La8BI#<La8BI#0]_8<L#4]_8<L#8]_8<L#<]_8<L# 145!<AP8J@#8AP8J@#4AP8J@#0AP8J@#<:T8K@#8:T8K@#4:T8K@#0:T8K@#<4X8K?#84X8K?#44X8K?#04X8K?#</]8K=#8/]8K=#4/]8K=#0/]8K=#<+a8L<#8+a8L<#4+a8L<#0+a8L<#<(e8L;#8(e8L;#4(e8L;#0(e8L;#<%i8L:#8%i8L:#4%i8L:#0%i8L:#<$m8L9#8$m8L9#4$m8L9#0$m8L9# 146!<(a8J0#8(a8J0#4(a8J0#0(a8J0#</e8K0#8/e8K0#4/e8K0#0/e8K0#<5i8K1#85i8K1#45i8K1#05i8K1#<:m8K3#8:m8K3#4:m8K3#0:m8K3#<>q8L4#8>q8L4#4>q8L4#0>q8L4#<Bu8L5#8Bu8L5#4Bu8L5#0Bu8L5#<Dy8L6#8Dy8L6#4Dy8L6#0Dy8L6#<E}8L7#8E}8L7#4E}8L7#0E}8L7# 147!8$m8L9)4$m8L9#0$m8L9#0%i8L:#4%i8L:#8%i8L:%0(e8L;#4(e8L;#8(e8L;%8+a8L<%4+a8L<#0+a8L<#0/]8K=#4/]8K=#8/]8K=%84X8K?%44X8K?#04X8K?#8:T8K@<4:T8K@#0:T8K@#8AP8J@34AP8J@#0AP8J@# 148!4$m8L9&8$m8L9#<$m8L9#<%i8L:#8%i8L:#4%i8L:$<(e8L;#8(e8L;#4(e8L;$4+a8L<$8+a8L<#<+a8L<#</]8K=#8/]8K=#4/]8K=$44X8K?$84X8K?#<4X8K?#4:T8K@98:T8K@#<:T8K@#4AP8J@28AP8J@#<AP8J@# 149!8E}8L7)4E}8L7#0E}8L7#0Dy8L6#4Dy8L6#8Dy8L6%0Bu8L5#4Bu8L5#8Bu8L5%0>q8L4#4>q8L4#8>q8L4%0:m8K3#4:m8K3#8:m8K3%85i8K1%45i8K1#05i8K1#8/e8K034/e8K0#0/e8K0#8(a8J0H4(a8J0#0(a8J0# 150!4E}8L7&8E}8L7#<E}8L7#<Dy8L6#8Dy8L6#4Dy8L6$<Bu8L5#8Bu8L5#4Bu8L5$<>q8L4#8>q8L4#4>q8L4$<:m8K3#8:m8K3#4:m8K3$45i8K1$85i8K1#<5i8K1#4/e8K028/e8K0#</e8K0#4(a8J0F8(a8J0#<(a8J0# 156!4)m8JAJ41i8JA28)m8JAV81i8JA34:e8HD28:e8HD38La8BI<4La8BI94]_8<Lb8]_8<L> 157!4]_8<Lb8]_8<L#<]_8<L#<La8BI#8La8BI#4La8BI94:e8HD98:e8HD#<:e8HD#<1i8JA#81i8JA#41i8JA24)m8JAJ8)m8JA#<)m8JA# 158!8]_8<L>4]_8<L#0]_8<L#0La8BI#4La8BI#8La8BI<8:e8HD<4:e8HD#0:e8HD#01i8JA#81i8JA341i8JA#8)m8JAV4)m8JA#0)m8JA# 159!48mAJ8A48iAJ8:48eAJ8:48aAJ8c81aAJ8C81eAJ8>81iAJ8>81mAJ8[ 160!L8T9JAGL1X9JAlH9U:JADH2X:JA4D:U;J@ED5X<J@#D/[<J@P@8X=J@L@2]=J?4<8]>J>8?/`>J>R<2a?J=488a@J=K;/e@J<S85e@J<#5:e@J;B82iAJ:459iAJ::81mAJ9n48mAJ9A 161!]8D8JAG]1H8JAlX9D9JADX2H9JAOT:E:JAET3H:JA#T.K;JAQP;E;J@EP6H;J@#P0K;J@PL8H<J@gL2L<J@oH:I<J@]H6L=J@8H0P=J?qD9L=J?MD4P>J?#@9P>J>MD/T>J>R@4T?J>#@0X?J=r<9T?J=M<6X@J=89:X@J<Y<2]@J<p88]@J<a;0a@J;S86a@J;#5;a@J;B;.eAJ;T83eAJ:#5:eAJ:B82iAJ9C49iAJ9:81mAJ8n48mAJ8A 162!m188JAmm848JAGi949JADi189JAOe95:JADe38:JAka:5:JAEa48:JA#a/;:JAQ]78;J@8]0<;J@OX98;J@GX2<<J@4T:9<J@ET5<<J@#T0?<J@PP9<=J@LP3@=J?4O/C=J?sL7@=J?8L1D>J?oI:A>J?]H6D>J?8E:E>J>MH1H>J>oD6H?J>8D1L?J>pA:I?J>Y@7L?J=8C/O?J=t@3P?J=4<9P@J=K?0T@J<S<5T@J<#9:T@J<h<2X@J<489X@J;A<0]@J;C87]@J;8;/aAJ:T84aAJ:#5:aAJ:B83eAJ:k59eAJ::81iAJ9C49iAJ9:81mAJ8[48mAJ8A 163!}8#8JAG}1(8JAmy9#9JADy1(9JAOu9$9JADu2(9JAlq:$:JAEq3(:JA#q.+:JAQm:$:JAEm5(:JA#m/+:JAQi7(;JAgi0,;J@Oe9(;J@Ee3,;J@4a:)<J@Ea6,<J@#a0/<J@P]9,<J@L]20<J@4Y:-<J@]X60=J@8X04=J?qT90=J?ET44=J?#T/7=J?sP84>J?LP38>J?4O/;>J?RL88>J?8L2<>J>4I;9>J>YH8<?J>8K/??J>RH3@?J>4G/D?J=tD8@?J>KD4D?J=#@9D?J=fD0H?J=r@6H@J=8=:I@J<Y@2L@J<4<9L@J<K?0P@J<S<6P@J<#9:P@J<h<3T@J;489T@J;f<0X@J;C87XAJ;a;/]AJ:T85]AJ:#5:]AJ:B;.aAJ:T83aAJ:#5:aAJ:B82eAJ9n59eAJ9:81iAJ9C49iAJ9:81mAJ8[48mAJ8A 164!4$m8L8&8$m8L8)8$i8L8%4$i8L8*8$e8L8%4$e8L8#7$a8L8%4$a8L8#1$a8L8$7$]8L8%4$]8L8#0$]8L8*4$X8L8)0$X8L8*3$T8L8%0$T8L8#-$T8L8$3$P8L8%0$P8L8;,$P8L8*0$L8L8),$L8L8=)$L8L8j/$H8L8%,$H8L8#)$H8L8$,$D8L8)($D8L8*,$@8L8)($@8L8#$$@8L8$+$<8L8%($<8L8#$$<8L8$($88L8##$88L8$($48L8)#$48L8$($08L8(#$08L8* 165!8$m8L8)4$m8L8&4$i8L8$8$i8L8(4$e8L8$8$e8L8#5$a8L8$8$a8L8#;$a8L8%5$]8L8$8$]8L8#<$]8L8(8$X8L8&<$X8L8(9$T8L8$<$T8L8#?$T8L8%9$P8L8N<$P8L8,@$P8L8(<$L8L8&@$L8L8+C$L8L8`=$H8L8$@$H8L8#C$H8L8%@$D8L8&D$D8L8(@$@8L8&D$@8L8#G$@8L8%A$<8L8$D$<8L8#G$<8L8%D$88L8#H$88L8%D$48L8&H$48L8%D$08L8*H$08L8( 166!88@/J8W41D/J8@41H0J8@41L0J8@42P1K7@42T3K7@43X4L7X44]6L7X44a7L8X44e7L8$45i8L8$85i8L8%85e7L8%85a7L8%86]6L9%86X4L9W87T3K9W87P1K9W88L0J8W88H0J8W88D/J8W41@/J8@45m8L8&85m8L8) 167!48@AJ8c81DAJ8>81H@J8>81L@J8>82P?K7>82T=K7>83X<L7_84]:L7_84a9L8_84e9L8%85i8L8%45i8L8$45e9L8$45a9L8e46]:L9e46X<L9d47T=K9d47P?K9:48L@J8:48H@J8:48DAJ8:81@AJ8C85m8L8)45m8L8& 170!0)m8JA#01i8JA#09e8JA#/?b8JA#4)m8JA#41i8JA#37f8JA#8)m8JA#7/j8JA#;&n8JA# 171!<)m8JA#8)m8JA#4)m8JA#1&n8JA#<1i8JA#81i8JA#5/j8JA#<9e8JA#97f8JA#=?b8JA# 172!;B`8JA#8Aa8JA#7:d8JA#49e8JA#32h8JA#01i8JA#/*l8JA#4Aa8JA#09e8JA#0Aa8JA# 173!1B`8JA#4Aa8JA#8Aa8JA#<Aa8JA#5:d8JA#89e8JA#<9e8JA#92h8JA#<1i8JA#=*l8JA# 189!4$e8L8#1$i8L8#0$m8L8#8$b8L8#4$i8L8#<$a8L8#8$e8L8#4$m8L8#8$i8L8#<$e8L8#8$m8L8#<$i8L8#<$m8L8#';

  const { KeySet, KeyMap } = root.TM.autodecoKeys ?? { KeySet: Set, KeyMap: Map }; // for tiles, see tm_autodeco_builds.js

  function makeEngine(A, D) {
    const S = A.stock; // stock name -> id
    const S0 = S; // (decorate's S is the line's samples)
    const STOCK_NAME = {};
    for (const n in S) STOCK_NAME[S[n]] = n;
    const BE = new Map(D.parts.map((p) => [p.i, p]));
    const FIRST = 1000;
    const isStock = (id) => id < FIRST;

    // ---- colours ----
    const C = { Default: 0, Summer: 1, Winter: 2, Desert: 3, Black: 32, DarkRed: 33, Brown: 34, Olive: 35, Green: 36, Teal: 37, Navy: 38, Purple: 39, DarkBrown: 40 };
    const BLOCK_CAT = new Set(Object.entries(A.cat).filter(([, c]) => c == 'Block').map(([i]) => +i));
    // Only Block-category parts take the custom colours; the game refuses a track with any other part in one.
    const okColour = (id, c) => c <= 3 || BLOCK_CAT.has(id);

    // ---- tiles ----
    // The game's tile rotation (module 5494.sR): a local tile turned by rot about the vertical, then onto up-axis a.
    function sR(e, t, n, i, a) {
      if (a === 1 || a === 3 || a === 5) {
        if (i === 1) [e, n] = [-n - 1, e];
        else if (i === 2) [e, n] = [-e - 1, -n - 1];
        else if (i === 3) [e, n] = [n, -e - 1];
      } else {
        if (i === 1) [e, n] = [n, -e - 1];
        else if (i === 2) [e, n] = [-e - 1, -n - 1];
        else if (i === 3) [e, n] = [-n - 1, e];
      }
      if (a === 1) [e, t] = [-e - 1, -t - 1];
      else if (a === 2) [e, t] = [t, -e - 1];
      else if (a === 3) [e, t] = [-t - 1, e];
      else if (a === 4) [t, n] = [-n - 1, t];
      else if (a === 5) [t, n] = [n, -t - 1];
      return [e, t, n];
    }
    const boxTiles = (boxes) => {
      const out = [];
      for (const [[x0, y0, z0], [x1, y1, z1]] of boxes) for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) out.push([x, y, z]);
      return out;
    };
    const localCache = new Map();
    function localTiles(id) {
      let t = localCache.get(id);
      if (!t) {
        const boxes = isStock(id) ? D.stockTiles?.[STOCK_NAME[id]] : BE.get(id)?.c;
        t = boxes ? boxTiles(boxes) : [[-2, 0, -2]];
        localCache.set(id, t);
      }
      return t;
    }
    const rotCache = new Map();
    function tiles(id, rot = 0, axis = 0) {
      const k = id * 48 + rot * 12 + axis;
      let t = rotCache.get(k);
      if (!t) {
        // A part turned by 45 degrees (rot 0.5, 1.5, ...) takes every tile its turned tiles overlap.
        t = rot % 1 ? root.TM.turnTiles(localTiles(id), rot, axis) : localTiles(id).map(([x, y, z]) => sR(x, y, z, rot, axis));
        rotCache.set(k, t);
      }
      return t;
    }
    const onSteps = (p) => Number.isInteger(p.x) && Number.isInteger(p.y) && Number.isInteger(p.z);
    // Whole tiles. A part on half steps (the fine grid) takes every whole tile its tiles overlap.
    const worldTiles = (p) => {
      const ts = tiles(p.id, p.rot || 0, p.axis || 0);
      if (onSteps(p)) return ts.map(([x, y, z]) => [x + p.x, y + p.y, z + p.z]);
      const cover = (v) => (Number.isInteger(v) ? [v] : [Math.floor(v), Math.floor(v) + 1]),
        seen = new Map();
      for (const [x, y, z] of ts) for (const a of cover(x + p.x)) for (const b of cover(y + p.y)) for (const c of cover(z + p.z)) seen.set(a + ',' + b + ',' + c, [a, b, c]);
      return [...seen.values()];
    };
    const partsTiles = (ps) => ps.flatMap(worldTiles);
    // The same as numbers (K below), in the same order: go(k) for each tile, until one returns true. Without making a list.
    // A tile's number is a sum of its three places, so a part's are its own plus the same steps wherever it stands.
    const stepCache = new Map();
    function someTile(p, go) {
      if (!onSteps(p)) return worldTiles(p).some(([x, y, z]) => go(K(x, y, z)));
      const key = p.id * 48 + (p.rot || 0) * 12 + (p.axis || 0);
      let steps = stepCache.get(key);
      if (!steps) stepCache.set(key, (steps = Float64Array.from(tiles(p.id, p.rot || 0, p.axis || 0), ([x, y, z]) => (x * 8192 + z) * 8192 + y)));
      const k = K(p.x, p.y, p.z);
      for (let i = 0; i < steps.length; i++) if (go(k + steps[i])) return true;
      return false;
    }
    // How high the top of a block that lies under road is over each of its tiles, turned: [x, z, height in layers, foot]. Our own
    // ones claim only a few of the tiles they fill (so that they can be laid by hand under a road): this is their true shape.
    // The last number is the layer its underside is in there (tall climbing curves go up in steps underneath).
    const topCache = new Map();
    function tops(id, rot = 0) {
      const key = id * 8 + rot * 2;
      let list = topCache.get(key);
      if (!list) {
        list = [];
        const [x0, z0, w, step, text] = A.tops?.[id] ?? [0, 0, 1, 1, ''],
          feet = A.feet?.[id];
        for (let i = 0; i < text.length; i++) {
          if (text[i] == ' ') continue;
          const h = (text.charCodeAt(i) - 35) / step,
            x = x0 + (i % w),
            z = z0 + Math.floor(i / w),
            f = feet?.find((q) => q[0] == Math.floor((x + 2) / 4) && q[1] == Math.floor((z + 2) / 4))?.[2] ?? 0;
          if (rot % 1) list.push([x, z, h, f]);
          else {
            const [a, , b] = sR(x, 0, z, rot, 0);
            list.push([a, b, h, f]);
          }
        }
        topCache.set(key, list);
      }
      return list;
    }
    // One number per tile (x, z within +-4096, layers -1024..7167).
    const K = (x, y, z) => ((x + 4096) * 8192 + (z + 4096)) * 8192 + (y + 1024);
    const K2 = (x, z) => (x + 4096) * 8192 + (z + 4096);

    // A part turned k quarter turns (counter-clockwise seen from above) about the grid vertex (px, pz).
    function turnPart(p, k, px = 0, pz = 0) {
      k = ((k % 4) + 4) % 4;
      if (!k) return { ...p };
      let dx = p.x - px,
        dz = p.z - pz;
      for (let i = 0; i < k; i++) [dx, dz] = [dz, -dx];
      const o = A.turn[(p.rot || 0) * 6 + (p.axis || 0)][k];
      return { ...p, x: px + dx, z: pz + dz, rot: (o / 6) | 0, axis: o % 6 };
    }
    const turnAll = (ps, k, px = 0, pz = 0) => ps.map((p) => turnPart(p, k, px, pz));
    const move = (ps, x, y, z) => ps.map((p) => ({ ...p, x: p.x + x, y: p.y + y, z: p.z + z }));

    // Seeded random numbers (mulberry32): the same seed gives the same decoration.
    function rng(seed) {
      let a = seed >>> 0 || 1;
      const r = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
      r.pick = (list) => list[Math.floor(r() * list.length)];
      r.chance = (p) => r() < p;
      return r;
    }

    // ---- what a part is ----
    const ROAD_CATS = new Set(['Road', 'RoadWide', 'RoadTurns', 'Special', 'Plane', 'WallTrack']);
    const SCENERY_TABS = new Set(['Deco', 'Structures', 'Stage and screens', 'Track walls', 'Blocks', 'Ice blocks', 'Snow blocks']);
    const SCENERY_F = (D.families ?? []).indexOf('Scenery');
    const isRoad = (id) => (isStock(id) ? ROAD_CATS.has(A.cat[id]) : !!BE.get(id) && BE.get(id).f !== SCENERY_F && !SCENERY_TABS.has(BE.get(id).t) && !BE.get(id).n.startsWith('Scenery'));
    const START = new Set([5, 91, 92, 93]),
      CHECK = new Set([52, 65, 75, 77]),
      FINISH = new Set([6, 74, 76, 78]);
    const isStart = (id) => START.has(id) || !!BE.get(id)?.o;
    const isCheck = (id) => CHECK.has(id) || BE.get(id)?.d?.type === 0;
    const isFinish = (id) => FINISH.has(id) || BE.get(id)?.d?.type === 1;
    // Our blocks with collision (they reshape the shared mountain mesh, see the header).
    const noPhysics = new Set(D.noPhysics ?? []);
    const hasCollision = (id) => {
      const p = BE.get(id);
      return !!p && (!!p.ph || p.m.some((m) => !noPhysics.has(m[0])));
    };

    const o = (name, x, y, z, rot = 0, axis = 0, color = 0) => {
      const id = S[name];
      if (id == null) throw new Error('no stock part ' + name);
      return { id, x, y, z, rot, axis, color: okColour(id, color) ? color : 0 };
    };

    // ==== objects =====================================================================================================
    // Scenery is our own Scenery blocks (tools/blocks/scenery.js, Scenery category): one part per rock, tree, house or
    // lamp, modelled whole. A copy differs by its turn and its colour slot (the Scenery palette: 1 summer, 2 snow on the
    // tops, 3 desert and dry, 32-40 the game's custom colours on each block's leaves, rock, roof, cloth, pole or planks).
    const SCENERY = {};
    for (const p of D.parts) if (p.n.startsWith('Scenery')) SCENERY[p.n.slice(7)] = p.i;
      else if (p.n.startsWith('DirtHay')) SCENERY[p.n] = p.i;
    const hasScenery = Object.keys(SCENERY).length > 0;
    // One scenery part at the origin: its turn is applied by the planner.
    const one = (name, color = 1) => {
      const id = SCENERY[name];
      return id == null ? [] : [{ id, x: 0, y: 0, z: 0, rot: 0, axis: 0, color }];
    };
    // The seasons: what the ground and the rock under it are made of. What stands and grows on it: tm_autodeco_land.js.
    const THEMES = {
      meadow: { label: 'Meadow', ground: C.Green, rock: C.Summer },
      autumn: { label: 'Autumn', ground: C.Green, rock: C.Summer }, // olive renders a bright yellow: the leaves carry the season
      winter: { label: 'Winter', ground: C.Winter, rock: C.Summer },
      desert: { label: 'Desert', ground: C.Desert, rock: C.Brown },
    };

    // ==== reading the track ===========================================================================================
    const N26 = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if (dx || dy || dz) N26.push([dx, dy, dz]);

    // parts: [{id, x, y, z, rot, axis, color, cp, so}] (cp: checkpoint order, so: start order).
    function readTrack(parts) {
      const occ = new KeySet(),
        road = new KeyMap(), // tile -> index of the road part
        roadCols = new KeyMap(), // column -> [lowest, highest] road layer
        roadTiles = [];
      const bounds = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
      let ours = false;
      const starts = [],
        checks = new Map(),
        finishes = [];
      parts.forEach((p, i) => {
        bounds.x0 = Math.min(bounds.x0, p.x);
        bounds.x1 = Math.max(bounds.x1, p.x);
        bounds.z0 = Math.min(bounds.z0, p.z);
        bounds.z1 = Math.max(bounds.z1, p.z);
        if (!isStock(p.id) && hasCollision(p.id)) ours = true;
        const t = worldTiles(p);
        const roadPart = isRoad(p.id);
        for (const [x, y, z] of t) {
          const k = K(x, y, z);
          occ.add(k);
          if (roadPart) {
            if (!road.has(k)) roadTiles.push([x, y, z]);
            road.set(k, i);
            const c = K2(x, z),
              r = roadCols.get(c);
            if (!r) roadCols.set(c, [y, y]);
            else (r[0] = Math.min(r[0], y)), (r[1] = Math.max(r[1], y));
          }
        }
        if (isStart(p.id)) starts.push(i);
        if (isCheck(p.id)) {
          const k = p.cp ?? 0;
          if (!checks.has(k)) checks.set(k, []);
          checks.get(k).push(i);
        }
        if (isFinish(p.id)) finishes.push(i);
      });
      starts.sort((a, b) => (parts[b].so ?? 0) - (parts[a].so ?? 0));
      return { parts, occ, road, roadCols, roadTiles, bounds, ours, starts, checks: [...checks.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]), finishes };
    }

    // ---- the route line ----
    // The path a car takes, as points in tiles (x, y, z) with air marked. From a Test run's recorded points (world
    // units) when given, else over the road tiles from the start through the checkpoints to the finish.
    function lineFromRun(T, pts) {
      const out = [];
      for (const p of pts) {
        const x = p.x / 5,
          y = p.y / 5,
          z = p.z / 5;
        const tx = Math.floor(x),
          ty = Math.floor(y - 0.3),
          tz = Math.floor(z);
        let near = false;
        for (let dx = -1; dx <= 1 && !near; dx++) for (let dz = -1; dz <= 1 && !near; dz++) for (let dy = -2; dy <= 1 && !near; dy++) if (T.road.has(K(tx + dx, ty + dy, tz + dz))) near = true;
        out.push({ x, y, z, air: !near, v: p.v });
      }
      return out;
    }

    // The shortest way over the road's tiles through every checkpoint. It cuts corners and guesses jumps in its own way: what it
    // passes stays clear too, in case a car goes there (see steps).
    function lineOverTiles(T) {
      const { road, roadTiles, parts } = T;
      if (!roadTiles.length) return [];
      // From here on a road tile is its number in roadTiles.
      const nth = new KeyMap(),
        R = roadTiles.length,
        FREE = -2;
      roadTiles.forEach(([x, y, z], i) => nth.set(K(x, y, z), i));
      const tilesOfParts = (idx) => {
        const s = new Set();
        for (const i of idx) for (const [x, y, z] of worldTiles(parts[i])) if (road.has(K(x, y, z))) s.add(nth.get(K(x, y, z)));
        return s;
      };
      const unK = (i) => roadTiles[i];
      const beside = new Array(R), // the road tiles round each one
        around = N26.map(([x, y, z]) => (x * 8192 + z) * 8192 + y);
      const roundIt = (i) => {
        const [x, y, z] = roadTiles[i],
          k = K(x, y, z),
          out = [];
        for (const d of around) {
          const n = nth.get(k + d);
          if (n !== undefined) out.push(n);
        }
        return (beside[i] = out);
      };
      const parent = new Int32Array(R),
        dist = new Int32Array(R),
        q = new Int32Array(R);
      // Road tiles bucketed by 8 x 8 columns, to find where a jump lands.
      const buckets = new Map();
      for (const [i, t] of roadTiles.entries()) {
        const b = K2(t[0] >> 3, t[2] >> 3);
        if (!buckets.has(b)) buckets.set(b, []);
        buckets.get(b).push(i);
      }
      let from = T.starts.length ? tilesOfParts([T.starts[0]]) : new Set([0]);
      const targets = T.checks.map(tilesOfParts);
      if (T.finishes.length) targets.push(tilesOfParts(T.finishes));
      const seen = new Uint8Array(R);
      for (const i of from) seen[i] = 1;
      const pts = [];
      const push = (k, air) => {
        const [x, y, z] = unK(k);
        pts.push({ x: x + 0.5, y: y + 0.2, z: z + 0.5, air });
      };
      for (const target of targets.length ? targets : [new Set()]) {
        let sources = from;
        // Breadth-first over the road from the sources until the target is reached; fresh: only road not yet driven.
        const bfs = (sources, fresh) => {
          parent.fill(FREE);
          let n = 0;
          for (const s of sources) (parent[s] = -1), (dist[s] = 0), (q[n++] = s);
          let hit = -1,
            far = sources.values().next().value;
          for (let h = 0; h < n; h++) {
            const k = q[h];
            if (target.has(k) && !sources.has(k)) {
              hit = k;
              break;
            }
            if (dist[k] > dist[far]) far = k;
            for (const i of beside[k] ?? roundIt(k)) {
              if (parent[i] != FREE || (fresh && seen[i] && !target.has(i))) continue;
              parent[i] = k;
              dist[i] = dist[k] + 1;
              q[n++] = i;
            }
          }
          const end = hit >= 0 ? hit : far,
            path = [];
          for (let k = end; k != -1; k = parent[k]) path.push(k);
          return { hit, end, path: path.reverse() };
        };
        for (let jumps = 0; jumps < 12; jumps++) {
          // Road not driven yet first; a route that crosses or shares road it already drove comes next; only road that
          // really stops is a jump.
          let found = bfs(sources, true);
          if (found.hit < 0) {
            const again = bfs(sources, false);
            if (again.hit >= 0) found = again;
          }
          const { hit, end, path } = found;
          for (const k of path) push(k, false), (seen[k] = 1);
          if (hit >= 0 || !targets.length) {
            from = new Set([end]);
            break;
          }
          // Not reachable on the road: the road ends here, so the car jumps. Land on the nearest road ahead.
          const [ex, ey, ez] = unK(end);
          const back = path[Math.max(0, path.length - 7)];
          const [bx, , bz] = unK(back);
          let hx = ex - bx,
            hz = ez - bz;
          const hl = Math.hypot(hx, hz) || 1;
          (hx /= hl), (hz /= hl);
          let best = null,
            bestScore = Infinity;
          for (let bxk = (ex >> 3) - 6; bxk <= (ex >> 3) + 6; bxk++)
            for (let bzk = (ez >> 3) - 6; bzk <= (ez >> 3) + 6; bzk++)
              for (const k of buckets.get(K2(bxk, bzk)) ?? []) {
                const t = roadTiles[k];
                if (seen[k]) continue;
                const dx = t[0] - ex,
                  dz = t[2] - ez,
                  d = Math.hypot(dx, dz, t[1] - ey);
                if (d > 48 || d < 1) continue;
                const ahead = (dx * hx + dz * hz) / (Math.hypot(dx, dz) || 1);
                const score = d * (ahead > 0.6 ? 1 : ahead > 0 ? 2.5 : 6);
                if (score < bestScore) (bestScore = score), (best = k);
              }
          if (best == null) break;
          const [lx, ly, lz] = unK(best);
          const steps = Math.ceil(Math.hypot(lx - ex, ly - ey, lz - ez));
          for (let s = 1; s < steps; s++) {
            const f = s / steps;
            pts.push({ x: ex + (lx - ex) * f + 0.5, y: ey + (ly - ey) * f + 0.2 + Math.sin(f * Math.PI) * steps * 0.12, z: ez + (lz - ez) * f + 0.5, air: true });
          }
          sources = new Set([best]);
          seen[best] = 1;
        }
      }
      // A guessed jump that passes right over road (within a tile, up to three layers above it) is on the road.
      for (const p of pts) {
        if (!p.air) continue;
        const fx = Math.floor(p.x),
          fy = Math.floor(p.y),
          fz = Math.floor(p.z);
        search: for (let dx = -1; dx <= 1; dx++)
          for (let dz = -1; dz <= 1; dz++)
            for (let dy = -3; dy <= 0; dy++)
              if (road.has(K(fx + dx, fy + dy, fz + dz))) {
                p.air = false;
                break search;
              }
      }
      // Smooth the stair-stepped tile path into a line.
      const sm = pts.map((p, i) => {
        if (p.air) return p;
        let x = 0,
          y = 0,
          z = 0,
          n = 0;
        for (let j = Math.max(0, i - 3); j <= Math.min(pts.length - 1, i + 3); j++) if (!pts[j].air) (x += pts[j].x), (y += pts[j].y), (z += pts[j].z), n++;
        return { x: x / n, y: y / n, z: z / n, air: false };
      });
      return sm;
    }

    // ---- the decks ----
    // Where a car can drive on a stock road part: a point for about every square tile of its surface, a wall's or a
    // ceiling's too, with the way the surface looks and the ways a guard wall shuts. From DECKS below, once for each turn.
    const WAY = (x, y, z) => (x + 1) * 9 + (y + 1) * 3 + z + 1; // number of a step to one of the 26 tiles round one (13: none)
    const wayOf = (x, y, z) => {
      const l = 0.38 * (Math.hypot(x, y, z) || 1),
        step = (v) => (v > l ? 1 : v < -l ? -1 : 0);
      return WAY(step(x), step(y), step(z));
    };
    const deckShapes = new Map(); // stock id -> [[x, y, z, nx, ny, nz, shut], ...] in tiles, as it stands at turn 0
    {
      const [shut, ...lists] = DECKS.split(' '),
        shuts = shut.split(',').map((v) => parseInt(v, 36)),
        c = (s, i) => {
          const v = s.charCodeAt(i);
          return v - 35 - (v > 39) - (v > 92);
        };
      for (const list of lists) {
        const [ids, s] = list.split('!'),
          out = [];
        for (let i = 0; i < s.length; i += 7) {
          const n = [3, 4, 5].map((k) => c(s, i + k) - 20),
            l = Math.hypot(...n);
          out.push([c(s, i) / 4 - 4.5, c(s, i + 1) / 16, c(s, i + 2) / 4 - 16.5, n[0] / l, n[1] / l, n[2] / l, shuts[c(s, i + 6)]]);
        }
        for (const id of ids.split(',')) deckShapes.set(+id, out);
      }
      // Our own parts that are a stock part in another material.
      const same = (a, b) => {
        const k = (id) => localTiles(id).map((t) => t.join()).sort().join(' ');
        return k(a) == k(b);
      };
      const names = Object.keys(S).filter((n) => deckShapes.has(S[n]));
      for (const p of D.parts) {
        const n = names.filter((m) => p.n.endsWith(m)).sort((a, b) => b.length - a.length)[0];
        if (n && same(p.i, S[n])) deckShapes.set(p.i, deckShapes.get(S[n]));
      }
    }
    const deckCache = new Map();
    function deckPoints(id, rot = 0, axis = 0) {
      const key = id * 48 + rot * 12 + axis;
      let out = deckCache.get(key);
      if (!out) {
        const shape = deckShapes.get(id);
        if (shape) {
          const R = rot % 1 ? root.TM.rotM(axis, rot) : D.rotations[axis][rot],
            by = (x, y, z) => [0, 3, 6].map((r) => R[r] * x + R[r + 1] * y + R[r + 2] * z);
          const to = [];
          for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) to[WAY(x, y, z)] = wayOf(...by(x, y, z));
          out = shape.map(([x, y, z, nx, ny, nz, shut]) => {
            let turned = 0;
            for (let i = 0; i < 27; i++) if ((shut >> i) & 1) turned |= 1 << to[i];
            return [...by(x, y, z), ...by(nx, ny, nz), turned];
          });
        } else out = tiles(id, rot, axis).map(([x, y, z]) => [x + 0.5, y + 0.1, z + 0.5, 0, 1, 0, -1]); // (-1: only its tiles are known)
        deckCache.set(key, out);
      }
      return out;
    }

    // The path a car takes over the road from the start through every checkpoint to the finish, when there is no Test run
    // to go by: on the deck and in its middle, up walls and round loops where the deck goes there, never through a guard
    // wall or back the way it came, over a jump to the road that a car lands on.
    function lineFromTrack(T) {
      const { parts, road } = T;
      const X = [], // the points of all decks: where
        N = [], // which way the deck looks
        shut = [],
        cover = [], // under a solid block: hardly a road
        ofPart = new Map(), // part -> its points
        cells = new KeyMap(), // tile -> the points in it
        cols = new KeyMap(); // column -> the points in it that a car can land on
      const solid = new KeySet();
      for (const p of parts) if (p.id == S.Block || /^PlaneWall/.test(STOCK_NAME[p.id] ?? '')) for (const t of worldTiles(p)) solid.add(K(...t));
      const tileOf = (v) => K(Math.floor(v[0]), Math.floor(v[1]), Math.floor(v[2]));
      const put = (map, k, v) => (map.has(k) ? map.get(k).push(v) : map.set(k, [v]));
      const near = (v, see) => {
        const x = Math.floor(v[0]),
          y = Math.floor(v[1]),
          z = Math.floor(v[2]);
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dz = -1; dz <= 1; dz++) {
              const list = cells.get(K(x + dx, y + dy, z + dz));
              if (list) for (let i = 0; i < list.length; i++) see(list[i]);
            }
      };
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
        sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
        cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
        unit = (a) => {
          const l = Math.hypot(a[0], a[1], a[2]) || 1;
          return [a[0] / l, a[1] / l, a[2] / l];
        };
      parts.forEach((p, i) => {
        if (!isRoad(p.id) || /^PlaneWall/.test(STOCK_NAME[p.id] ?? '')) return;
        const mine = [];
        for (const [x, y, z, nx, ny, nz, s] of deckPoints(p.id, p.rot || 0, p.axis || 0)) {
          const v = [x + p.x, y + p.y, z + p.z];
          // Where two decks lie in each other they are one, with the guard walls of both.
          let same = -1;
          near(v, (j) => same < 0 && Math.abs(X[j][0] - v[0]) + Math.abs(X[j][1] - v[1]) + Math.abs(X[j][2] - v[2]) < 0.4 && N[j][0] * nx + N[j][1] * ny + N[j][2] * nz > 0.9 && (same = j));
          if (same >= 0) {
            if (s != -1) shut[same] = shut[same] == -1 ? s : shut[same] | s;
          } else {
            same = X.length;
            X.push(v), N.push([nx, ny, nz]), shut.push(s), cover.push(solid.has(K(Math.floor(v[0] + 0.3 * nx), Math.floor(v[1] + 0.3 * ny), Math.floor(v[2] + 0.3 * nz))));
            put(cells, tileOf(v), same);
            if (ny >= 0.2) put(cols, K2(Math.floor(v[0]), Math.floor(v[2])), same);
          }
          mine.push(same);
        }
        ofPart.set(i, mine);
      });
      if (!X.length) return [];
      // The points a car can roll to from one: next to it on the same surface, and no guard wall between.
      const known = [];
      const waysFrom = (a) => {
        if (known[a]) return known[a];
        const out = [],
          u = X[a],
          n = N[a];
        near(u, (b) => {
          if (b == a) return;
          const d = sub(X[b], u),
            l = Math.hypot(...d);
          if (l < 0.3 || l > 1.8) return;
          if (shut[a] == -1 || shut[b] == -1) {
            if (Math.abs(d[1]) > 1.2 || l > 1.75) return;
          } else if (dot(n, N[b]) < 0.55 || Math.abs(dot(d, n)) > 0.1 + 0.42 * l || Math.abs(dot(d, N[b])) > 0.1 + 0.42 * l) return;
          if (shut[a] != -1 && (shut[a] >> wayOf(...d)) & 1) return;
          if (shut[b] != -1 && (shut[b] >> wayOf(-d[0], -d[1], -d[2])) & 1) return;
          out.push(b);
        });
        return (known[a] = out);
      };

      // A step down over a deck's edge onto other road right below.
      const stepDown = (a, b) => {
        const x = X[b][0] - X[a][0],
          y = X[b][1] - X[a][1],
          z = X[b][2] - X[a][2];
        if (y > -0.3 || y < -2.6 || N[a][1] < 0.5 || N[b][1] < 0.5) return false;
        const l = Math.hypot(x, z);
        if (l < 0.3 || l > 1.8 || y > -0.3 || y < -2.6 || N[a][1] < 0.5 || N[b][1] < 0.5) return false;
        if ([shut[a], shut[b]].some((s, i) => s != -1 && (s >> (i ? wayOf(-x, 0, -z) : wayOf(x, 0, z))) & 1)) return false;
        return !(cols.get(K2(Math.floor(X[b][0]), Math.floor(X[b][2]))) ?? []).some((c) => X[c][1] > X[b][1] + 0.25 && X[c][1] < X[a][1] + 1.2);
      };
      const below = (a, way) => {
        const out = [],
          [x, y, z] = X[a].map(Math.floor);
        for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 0; dy <= 3; dy++) {
          const list = cells.get(K(x + dx, y - way * dy, z + dz));
          if (list) for (const b of list) if (way > 0 ? stepDown(a, b) : stepDown(b, a)) out.push(b);
        }
        return out;
      };
      const driven = new Array(X.length), // which way the route went over it before
        aim = new Uint8Array(X.length);
      const flat = (v) => {
        const l = Math.hypot(v[0], v[2]);
        return l > 0.05 ? [v[0] / l, v[2] / l] : null;
      };
      // Where a car that leaves the deck at a, going the way t, can come down: [point, tiles through the air, cost].
      const flights = new KeyMap(), // from where, and about which way -> its place in fAt
        fAt = [0], // the landings of place i are fAt[i]..fAt[i + 1] in the lists below
        upright = [], // whether one of them is straight up or down
        tookOf = [], // the number of the last search that took them, what that way had cost, and for how much of a turn
        tookAt = [],
        tookBent = [];
      let fRoom = 1 << 14,
        fTo = new Int32Array(fRoom), // the point
        fNum = new Float64Array(3 * fRoom), // its cost, and the way there over the ground: x, z
        fWay = new Int8Array(fRoom); // the number of that way (-1: straight up or down)
      // The points of cols once more, column by column in a grid over all of them, each with its height: at[cell]..at[cell + 1].
      const size = X.length,
        x0 = X.reduce((m, v) => Math.min(m, Math.floor(v[0])), Infinity),
        z0 = X.reduce((m, v) => Math.min(m, Math.floor(v[2])), Infinity),
        wide = X.reduce((m, v) => Math.max(m, Math.floor(v[0])), -Infinity) - x0 + 1,
        deep = X.reduce((m, v) => Math.max(m, Math.floor(v[2])), -Infinity) - z0 + 1,
        colAt = new Int32Array(wide * deep + 1),
        colOf = new Int32Array(size),
        colY = new Float64Array(size);
      {
        let n = 0;
        for (let i = 0; i < wide; i++)
          for (let j = 0; j < deep; j++) {
            for (const b of cols.get(K2(i + x0, j + z0)) ?? []) (colOf[n] = b), (colY[n++] = X[b][1]);
            colAt[i * deep + j + 1] = n;
          }
      }
      const TURNS = [0, -8, 8, -16, 16, -24, 24].map((turn) => [turn, Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]),
        least = new Float64Array(size).fill(Infinity); // the least cost to come down at a point, while one set of landings is made
      const DROP = Float64Array.from({ length: 65 }, (_, d) => (d * d) / 1600 - 0.6),
        NEAR8 = Float64Array.from({ length: 65 }, (_, d) => 36 + 3 * Math.min(8, d));
      let here = new Float64Array(size),
        last = new Float64Array(size);
      const longer = (A) => {
        const B = new A.constructor(2 * A.length);
        B.set(A);
        return B;
      };
      const landings = (a, go) => {
        const course = Math.round((Math.atan2(go[2], go[0]) * 45) / Math.PI), // steps of 4 degrees
          climb = Math.round((Math.asin(Math.max(-1, Math.min(1, go[1]))) * 180) / Math.PI),
          key = (a * 256 + climb + 90) * 128 + course + 64,
          known = flights.get(key);
        if (known) return known;
        const lift = (climb * Math.PI) / 180,
          flatly = Math.cos(lift),
          t = [Math.cos((course * Math.PI) / 45) * flatly, Math.sin(lift), Math.sin((course * Math.PI) / 45) * flatly],
          to = [],
          steep = Math.abs(t[1]) > 0.85,
          h = flat(t) ?? [0, 0],
          n = flat(N[a]);
        const heads = steep && n ? [n, [-n[0], -n[1]]] : [h];
        for (const [hx, hz] of heads)
          for (const [turn, c, s] of TURNS) {
            const dx = hx * c - hz * s,
              dz = hx * s + hz * c,
              rise = steep ? (t[1] > 0 ? 2 : -2) : t[1] / Math.hypot(t[0], t[2]);
            // A ramp is left the way it climbs or falls, not over its side.
            const askew = !steep && n && N[a][1] < 0.99 ? 100 * Math.abs(dx * n[1] - dz * n[0]) : 0;
            const [ax, ay, az] = X[a];
            const reach = steep ? 14 : 64,
              swing = 2 * Math.abs(turn);
            let had = 0; // how many are in last
            for (let d = 1; d <= reach; d++) {
              const i = Math.floor(ax + dx * d) - x0,
                j = Math.floor(az + dz * d) - z0;
              let n = 0;
              if (i >= 0 && j >= 0 && i < wide && j < deep) {
                const least0 = DROP[d],
                  near8 = NEAR8[d],
                  far8 = Math.min(1, d / 8);
                search: for (let e = colAt[i * deep + j], end = colAt[i * deep + j + 1]; e < end; e++) {
                  const up = colY[e] - ay,
                    fall = rise * d - up; // how far gravity has pulled it off its first way
                  if (fall < least0 || (steep && up > 7)) continue;
                  const b = colOf[e];
                  if (b == a) continue;
                  here[n++] = up;
                  // The near edge of a road, and every eighth tile on (faster cars fly further).
                  if (d % 8) for (let q = 0; q < had; q++) if (Math.abs(last[q] - up) < 1.2) continue search;
                  const known = least[b];
                  if (near8 + 2.2 * Math.max(d, Math.abs(up)) + swing >= known) continue; // it can only cost more
                  const speed = d / Math.sqrt(Math.max(0.05, fall)), // tiles a second, about
                    far = Math.hypot(d, up),
                    cost = near8 + 2.2 * far + swing + 5 * Math.max(0, 7 - speed) * far8 + askew + (steep ? 25 : 0) + (N[b][1] < 0.7 ? 8 : 0);
                  if (known == Infinity) to.push(b);
                  if (cost < known) least[b] = cost;
                }
              }
              const was = last;
              (last = here), (here = was), (had = n);
            }
          }
        let n1 = fAt.at(-1);
        while (n1 + to.length > fRoom) (fTo = longer(fTo)), (fNum = longer(fNum)), (fWay = longer(fWay)), (fRoom *= 2);
        for (const b of to) {
          const h = flat([X[b][0] - X[a][0], 0, X[b][2] - X[a][2]]);
          (fTo[n1] = b), (fNum[3 * n1] = least[b]), (fWay[n1] = h ? wayOf(h[0], 0, h[1]) : -1);
          if (h) (fNum[3 * n1 + 1] = h[0]), (fNum[3 * n1 + 2] = h[1]);
          n1++;
          least[b] = Infinity;
        }
        const list = fAt.length - 1;
        upright.push(false);
        for (let e = fAt[list]; e < n1; e++) if (fWay[e] < 0) upright[list] = true;
        fAt.push(n1);
        flights.set(key, list);
        return list;
      };
      // The cheapest drive from a point, going the way head, to a point that is aimed at. Every step remembers how much the
      // car has turned lately, so that it never swings round on the spot.
      const TURN = [0, 0.6, 2.5, 30];
      // The steps from a point: [to, length, the way there x, y, z, its number].
      const stepsOf = [],
        above = []; // the points one can step down from to one
      const stepsFrom = (a) =>
        (stepsOf[a] ??= waysFrom(a).map((b) => {
          const d = sub(X[b], X[a]),
            l = Math.hypot(d[0], d[1], d[2]);
          return [b, l, d[0] / l, d[1] / l, d[2] / l, wayOf(d[0], d[1], d[2]), 0];
        }).concat(
          below(a, 1).map((b) => {
            const d = sub(X[b], X[a]),
              l = Math.hypot(d[0], d[2]);
            return [b, Math.hypot(l, d[1]), d[0] / l, 0, d[2] / l, wayOf(d[0], 0, d[2]), 12];
          }),
        ));
      // The same for the search, one after the other in the lists below: those from a are sAt[a]..sEnd[a] (-1: not made yet).
      let sRoom = 1 << 14,
        sMade = 0,
        sTo = new Int32Array(sRoom),
        sNum = new Float64Array(5 * sRoom), // length, x, y, z, 12 for a step down
        sWay = new Uint8Array(sRoom);
      const sAt = new Int32Array(size).fill(-1),
        sEnd = new Int32Array(size);
      const lineUp = (a) => {
        const list = stepsFrom(a);
        while (sMade + list.length > sRoom) {
          (sTo = longer(sTo)), (sNum = longer(sNum)), (sWay = longer(sWay)), (sRoom *= 2);
        }
        sAt[a] = sMade;
        for (const [b, l, x, y, z, way, down] of list) {
          (sTo[sMade] = b), (sWay[sMade] = way);
          (sNum[5 * sMade] = l), (sNum[5 * sMade + 1] = x), (sNum[5 * sMade + 2] = y), (sNum[5 * sMade + 3] = z), (sNum[5 * sMade + 4] = down);
          sMade++;
        }
        sEnd[a] = sMade;
      };
      const hidden = Float64Array.from(cover, (c) => (c ? 5 : 1)),
        onWall = Float64Array.from(N, (n) => (n[1] < 0.5 ? 1.2 : 1));
      // What the search knows of each state (a point, the way the car goes, how much it turned): room grows as needed.
      let room = 1 << 16,
        at = new Int32Array(room),
        prev = new Int32Array(room),
        turned = new Uint8Array(room), // 4 x quarter-right-angles turned lately + steps since
        closed = new Uint8Array(room), // done with
        cost = new Float64Array(room),
        own = new Int32Array(room), // its place in low and which
        dir = new Float64Array(3 * room),
        flew = [], // the way the car left the deck before it, null: it did not
        count = 0,
        drives = 0;
      const grow = () => {
        (at = longer(at)), (prev = longer(prev)), (turned = longer(turned)), (closed = longer(closed)), (cost = longer(cost)), (own = longer(own)), (dir = longer(dir)), (room *= 2);
      };
      // Which state is which: for each way and turn a sheet over all points, in pieces of 256 points that are made when the
      // search gets there. least it cost (never under it; Infinity: not reached, -Infinity: done with) and its number.
      // (In them the points are in the order of their place, so that those a search looks at together lie together.)
      const spot = new Int32Array(size);
      {
        const by = Int32Array.from({ length: size }, (_, i) => i),
          block = Int32Array.from(X, (v) => ((Math.floor(v[0]) - x0) >> 3) * ((deep >> 3) + 1) + ((Math.floor(v[2]) - z0) >> 3));
        by.sort((a, b) => block[a] - block[b] || a - b);
        by.forEach((i, n) => (spot[i] = n));
      }
      const SHEET = (size >> 8) + 1,
        pieceAt = new Int32Array(27 * 16 * SHEET); // + 1, 0: none
      let pieces = 0,
        low = new Float32Array(1 << 16),
        which = new Int32Array(1 << 16);
      const place = (s, way, bc) => {
        const q = (way * 16 + bc) * SHEET + (s >> 8);
        let p = pieceAt[q];
        if (!p) {
          p = pieceAt[q] = ++pieces;
          if (p << 8 > low.length) (low = longer(low)), (which = longer(which));
          low.fill(Infinity, (p - 1) << 8, p << 8);
        }
        return ((p - 1) << 8) + (s & 255);
      };
      const drive = (from, head) => {
        const done = new Set(),
          passed = new Uint8Array(size), // what is in done
          heap = [],
          rank = []; // of each entry of the heap
        pieceAt.fill(0);
        pieces = count = 0;
        drives++;
        // At least this much is still to come: the way that rolls there, or a jump and the straight way.
        const roll = new Float64Array(X.length).fill(Infinity),
          lo = [Infinity, Infinity, Infinity],
          hi = [-Infinity, -Infinity, -Infinity];
        const add = (v, r) => {
          let i = heap.length;
          heap.push(v), rank.push(r);
          while (i) {
            const q = (i - 1) >> 1;
            if (rank[q] <= r) break;
            (heap[i] = heap[q]), (rank[i] = rank[q]), (i = q);
          }
          (heap[i] = v), (rank[i] = r);
        };
        const pop = () => {
          const top = heap[0],
            v = heap.pop(),
            r = rank.pop(),
            n = heap.length;
          if (n) {
            let i = 0;
            for (;;) {
              let c = 2 * i + 1;
              if (c >= n) break;
              if (c + 1 < n && rank[c + 1] < rank[c]) c++;
              if (rank[c] >= r) break;
              (heap[i] = heap[c]), (rank[i] = rank[c]), (i = c);
            }
            (heap[i] = v), (rank[i] = r);
          }
          return top;
        };
        aim.forEach((on, i) => {
          if (!on) return;
          for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], X[i][k])), (hi[k] = Math.max(hi[k], X[i][k]));
          add(i, (roll[i] = 0));
        });
        while (heap.length) {
          const r = rank[0],
            a = pop();
          if (r > roll[a]) continue;
          if (sAt[a] < 0) lineUp(a);
          for (let e = sAt[a]; e < sEnd[a]; e++) if (!sNum[5 * e + 4] && r + sNum[5 * e] < roll[sTo[e]]) add(sTo[e], (roll[sTo[e]] = r + sNum[5 * e]));
          for (const b of (above[a] ??= below(a, -1))) if (r + 12 < roll[b]) add(b, (roll[b] = r + 12));
        }
        // Road it drove before costs more, and going back over it the wrong way is the last thing a track asks for.
        const back = (b, x, y, z) => (!driven[b] ? 1 : driven[b][0] * x + driven[b][1] * y + driven[b][2] * z < -0.4 ? 7 : 1.5);
        const ahead = new Float64Array(size).fill(-1); // worked out once for each point
        const togo = (i) => {
          if (lo[0] > hi[0]) return 0;
          const v = X[i];
          return Math.min(roll[i], 39 + Math.hypot(Math.max(0, lo[0] - v[0], v[0] - hi[0]), Math.max(0, lo[1] - v[1], v[1] - hi[1]), Math.max(0, lo[2] - v[2], v[2] - hi[2])));
        };
        const come = (s, dx, dy, dz, way, b, c, g, p, f) => {
          const h = place(spot[s], way, 4 * b + c);
          if (low[h] <= g) return;
          let m;
          if (low[h] < Infinity) {
            m = which[h];
            if (cost[m] <= g) return; // (low is rounded up)
          } else {
            if (count == room) grow();
            m = count++;
            (which[h] = m), (at[m] = s), (turned[m] = 4 * b + c), (closed[m] = 0), (own[m] = h);
          }
          low[h] = g * (1 + 2e-7);
          (cost[m] = g), (prev[m] = p), (dir[3 * m] = dx), (dir[3 * m + 1] = dy), (dir[3 * m + 2] = dz);
          flew[m] = f;
          if (ahead[s] < 0) ahead[s] = togo(s);
          add(m, g + ahead[s]);
        };
        come(from, ...head, wayOf(...head), 0, 3, 0, -1, null);
        let hit = -1,
          last = 0;
        while (heap.length && count < 1.5e6) {
          const m = pop();
          if (closed[m]) continue;
          closed[m] = 1;
          low[own[m]] = -Infinity;
          const a = at[m],
            bent = turned[m] >> 2,
            calm = turned[m] & 3;
          last = m;
          if (!passed[a]) (passed[a] = 1), done.add(a);
          if (aim[a] && prev[m] >= 0) {
            hit = m;
            break;
          }
          const n = N[a],
            k = dir[3 * m] * n[0] + dir[3 * m + 1] * n[1] + dir[3 * m + 2] * n[2],
            t = unit([dir[3 * m] - k * n[0], dir[3 * m + 1] - k * n[1], dir[3 * m + 2] - k * n[2]]);
          let on = false;
          if (sAt[a] < 0) lineUp(a);
          for (let e = sAt[a], end = sEnd[a]; e < end; e++) {
            const b = sTo[e],
              l = sNum[5 * e],
              ux = sNum[5 * e + 1],
              uy = sNum[5 * e + 2],
              uz = sNum[5 * e + 3],
              more = sNum[5 * e + 4],
              way = sWay[e];
            const c = ux * t[0] + uy * t[1] + uz * t[2],
              turn = c > 0.86 ? 0 : c > 0.42 ? 1 : c > -0.3 ? 2 : 4;
            if (c > 0.6 && !more) on = true;
            let g = cost[m] + more + l * back(b, ux, uy, uz) * hidden[b] * onWall[b];
            if (turn == 4) g += 500; // turned round on the spot: only where nothing else leads on
            else if (turn) g += TURN[Math.min(3, bent + turn)] + (calm ? 0 : 1.5);
            const still = calm == 3 || (!turn && calm == 2);
            come(b, ux, uy, uz, way, turn == 4 ? 0 : turn ? Math.min(3, bent + turn) : still ? Math.max(0, bent - 1) : bent, turn ? 0 : still ? (bent > 1 ? 0 : 3) : calm + 1, g, m, null);
          }
          if (!on && (shut[a] == -1 || !((shut[a] >> wayOf(...t)) & 1))) {
            // The way it was going over the last tiles, not the last step's only.
            let q = m;
            for (let i = 0; i < 4 && prev[q] >= 0 && !flew[q]; i++) q = prev[q];
            let w = q == m ? t : unit(sub(X[a], X[at[q]]));
            const kw = dot(w, n);
            w = unit([w[0] - kw * n[0], w[1] - kw * n[1], w[2] - kw * n[2]]);
            if (dot(w, t) < 0.7) w = t;
            const swung = 20 * bent; // a jump is taken straight, not out of a turn
            const list = landings(a, w);
            // Taken from the same place the same way at no more cost before: every one of them is known at least as cheap already.
            const again = tookOf[list] == drives && tookAt[list] <= cost[m] && tookBent[list] <= swung;
            if (again && !upright[list]) continue;
            if (!again) (tookOf[list] = drives), (tookAt[list] = cost[m]), (tookBent[list] = swung);
            for (let e = fAt[list], end = fAt[list + 1]; e < end; e++) {
              if (again && fWay[e] >= 0) continue;
              const b = fTo[e],
                g = cost[m] + fNum[3 * e] + swung;
              if (fWay[e] < 0) come(b, w[0], 0, w[2], wayOf(w[0], 0, w[2]), 0, 3, g, m, w);
              else come(b, fNum[3 * e + 1], 0, fNum[3 * e + 2], fWay[e], 0, 3, g, m, w);
            }
          }
        }
        const path = [];
        for (let m = hit >= 0 ? hit : last; m >= 0; m = prev[m]) path.push({ i: at[m], fly: flew[m] ?? false, head: [dir[3 * m], dir[3 * m + 1], dir[3 * m + 2]] });
        return { found: hit >= 0, path: path.reverse(), done };
      };
      // No way there: from the road that can be reached, straight over to the road the aim is on, where they are closest.
      const across = (done) => {
        const there = new Set();
        const q = [];
        for (let i = 0; i < aim.length; i++) if (aim[i]) there.add(i), q.push(i);
        for (let h = 0; h < q.length && q.length < 2e5; h++) for (const b of waysFrom(q[h])) if (!there.has(b)) there.add(b), q.push(b);
        const grid = (set) => {
          const m = new Map();
          for (const i of set) put(m, K(Math.floor(X[i][0] / 8), Math.floor(X[i][1] / 8), Math.floor(X[i][2] / 8)), i);
          return [...m.values()];
        };
        const from = grid(done),
          to = grid(there),
          pairs = [];
        for (const a of from) for (const b of to) pairs.push([Math.hypot(...sub(X[a[0]], X[b[0]])), a, b]);
        pairs.sort((a, b) => a[0] - b[0]);
        let best = null,
          least = Infinity;
        for (const [d, a, b] of pairs) {
          if (d - 28 > least) break;
          for (const i of a)
            for (const j of b) {
              const [dx, dy, dz] = sub(X[j], X[i]),
                l = Math.hypot(dx, dz) + (dy > 0 ? 3 * dy : -0.5 * dy);
              if (l < least && !done.has(j)) (least = l), (best = [i, j]);
            }
        }
        return best;
      };

      // ---- the drive, checkpoint by checkpoint ----
      const first = T.starts.length ? T.starts[0] : +ofPart.keys().next().value,
        p0 = parts[first],
        gate = T.starts.length ? (p0.rot % 1 ? root.TM.rotM(p0.axis || 0, p0.rot) : D.rotations[p0.axis || 0][p0.rot || 0]) : null;
      const targets = T.checks.slice();
      if (T.finishes.length) targets.push(T.finishes);
      let head = gate ? [-gate[2], -gate[5], -gate[8]] : [0, 0, -1],
        now = ofPart.get(first)?.[0] ?? 0;
      // It begins in the middle of the start.
      for (const i of ofPart.get(first) ?? []) if (Math.hypot(...sub(X[i], [p0.x, p0.y, p0.z])) < Math.hypot(...sub(X[now], [p0.x, p0.y, p0.z]))) now = i;
      const path = [{ i: now, fly: false }];
      const go = (steps) => {
        for (const s of steps) {
          path.push(s);
          // (over the road's whole width)
          let round = [s.i];
          for (let d = 0; d < 4; d++) {
            for (const b of round) driven[b] = s.head;
            if (d < 3) round = [...new Set(round.flatMap(waysFrom))].filter((b) => driven[b] != s.head && Math.abs(dot(sub(X[b], X[s.i]), s.head)) < 1.2);
          }
        }
        if (steps.length) (now = steps.at(-1).i), (head = steps.at(-1).head);
      };
      // Through the middle of a gate, not past its corner.
      const through = (i) => {
        const own = ofPart.get(i) ?? [],
          mid = [0, 1, 2].map((k) => own.reduce((s, j) => s + X[j][k], 0) / own.length),
          far = own.map((j) => Math.hypot(...sub(X[j], mid))),
          least = Math.min(...far);
        const goal = new Set(own.filter((_, k) => far[k] < Math.max(1.3, least + 0.3)));
        // A gate reaches over other road laid on its own.
        for (const j of [...goal]) for (const up of [0, 1, 2]) for (const o of cells.get(K(Math.floor(X[j][0]), Math.floor(X[j][1]) + up, Math.floor(X[j][2]))) ?? []) if (X[o][1] >= X[j][1] && N[o][1] > 0.5) goal.add(o);
        return [...goal];
      };
      for (const target of targets) {
        const goals = target.flatMap(through);
        if (!goals.length) continue;
        for (const i of goals) aim[i] = 1;
        for (let hops = 0; hops < 6; hops++) {
          const { found, path: way, done } = drive(now, head);
          if (found) {
            way.at(-1).gate = true;
            go(way.slice(1));
            break;
          }
          const hop = across(done);
          if (!hop) break;
          // To where it leaves the road, and over.
          const [a, b] = hop,
            was = goals.filter((i) => aim[i]);
          for (const i of was) aim[i] = 0;
          aim[a] = 1;
          const to = a == now ? null : drive(now, head);
          aim[a] = 0;
          for (const i of was) aim[i] = 1;
          if (to?.found) go(to.path.slice(1));
          const h = flat(sub(X[b], X[a])) ?? [head[0], head[2]];
          go([{ i: b, fly: head, head: [h[0], 0, h[1]], hop: true }]);
          if (aim[b]) break;
        }
        for (const i of goals) aim[i] = 0;
      }
      if (!targets.length) {
        const { path: way } = drive(now, head);
        go(way.slice(1));
      }
      // Right through the last gate.
      for (let s = 0; s < 4; s++) {
        const b = waysFrom(now).map((i) => [i, dot(unit(sub(X[i], X[now])), head)]).sort((a, b) => b[1] - a[1])[0];
        if (!b || b[1] < 0.8) break;
        go([{ i: b[0], fly: false, head }]);
      }

      // ---- into the middle of the deck ----
      // The deck near a place that looks about the way n: how far off it v is, and its own way there.
      const deckAt = (v, n) => {
        let h = 0,
          w = 0,
          m = [0, 0, 0],
          best = -1,
          least = Infinity;
        near(v, (i) => {
          const d = sub(v, X[i]),
            o = dot(d, N[i]),
            c = dot(N[i], n);
          if (c < 0.5 || Math.abs(o) > 0.9) return;
          const l = Math.hypot(...d);
          if (l < least) (least = l), (best = i);
          const g = Math.max(0, 1.5 - Math.hypot(l * l - o * o > 0 ? Math.sqrt(l * l - o * o) : 0)) ** 2;
          (h += o * g), (w += g);
          for (let k = 0; k < 3; k++) m[k] += N[i][k] * g;
        });
        return best < 0 || !w ? null : { i: best, off: h / w, n: unit(m), far: least };
      };
      const runs = [[]];
      for (const s of path) {
        if (s.fly) runs.push([]);
        runs.at(-1).push(s);
      }
      const REACH = 8; // a wider place has no middle that a car would look for
      const lines = runs.map((run) => {
        let P = run.map((s) => X[s.i].slice()),
          M = run.map((s) => N[s.i]);
        const n = P.length,
          mean = (list, i, r, k) => {
            let s = 0,
              c = 0;
            r = Math.min(r, i, n - 1 - i);
            for (let j = i - r; j <= i + r; j++) (s += k == null ? list[j] : list[j][k]), c++;
            return s / c;
          };
        const settle = () => {
          P.forEach((v, i) => {
            const d = deckAt(v, M[i]);
            if (d) (M[i] = d.n), (P[i] = [v[0] - d.off * d.n[0], v[1] - d.off * d.n[1], v[2] - d.off * d.n[2]]);
          });
        };
        const smooth = (r) => {
          P = P.map((_, i) => [0, 1, 2].map((k) => mean(P, i, r, k)));
        };
        if (n < 3) return { P, M };
        smooth(2), settle();
        for (let round = 0; round < 3; round++) {
          const side = [],
            lo = [],
            hi = [];
          for (let i = 0; i < n; i++) {
            const t = unit(sub(P[Math.min(n - 1, i + 2)], P[Math.max(0, i - 2)])),
              s = unit(cross(M[i], t)),
              d = deckAt(P[i], M[i]);
            side.push(s);
            let a = 0,
              b = 0;
            if (d) {
              const seen = new Set([d.i]),
                q = [d.i];
              for (let h = 0; h < q.length; h++)
                for (const j of [q[h], ...waysFrom(q[h])]) {
                  if (seen.has(j) && h) continue;
                  seen.add(j);
                  const v = sub(X[j], P[i]),
                    along = Math.abs(dot(v, t)),
                    o = dot(v, s);
                  if (along > 1.3 || Math.abs(o) > REACH || dot(N[j], M[i]) < 0.6 || cover[j]) continue;
                  if (j != d.i) q.push(j);
                  if (along < 0.85) (a = Math.min(a, o - 0.5)), (b = Math.max(b, o + 0.5));
                }
            }
            lo.push(a), hi.push(b);
          }
          // A side road opens the edge for a few tiles only: the narrowest near by counts.
          const shift = lo.map((_, i) => {
            let a = -REACH,
              b = REACH;
            for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) (a = Math.max(a, lo[j])), (b = Math.min(b, hi[j]));
            return (a + b) / 2;
          });
          P = P.map((v, i) => {
            const m = mean(shift, i, 3) * 0.8;
            return [v[0] + side[i][0] * m, v[1] + side[i][1] * m, v[2] + side[i][2] * m];
          });
          settle(), smooth(2), settle();
        }
        // Where the way turns back right behind a gate, the smoothing must not cut the gate off.
        run.forEach((s, g) => {
          if (!s.gate) return;
          const d = sub(X[s.i], P[g]);
          if (Math.hypot(...d) < 0.8) return;
          for (let i = Math.max(0, g - 5); i <= Math.min(n - 1, g + 5); i++) {
            const f = (1 - (Math.abs(i - g) / 6) ** 2) ** 2;
            P[i] = [P[i][0] + d[0] * f, P[i][1] + d[1] * f, P[i][2] + d[2] * f];
          }
        });
        return { P, M };
      });

      // ---- the points ----
      const pts = [];
      const lift = 0.1; // about where a car's middle is over the deck
      const push = (v, air) => {
        const l = pts.at(-1);
        if (!l || Math.hypot(v[0] - l.x, v[1] - l.y, v[2] - l.z) > 0.02) pts.push({ x: v[0], y: v[1], z: v[2], air });
      };
      lines.forEach(({ P, M }, r) => {
        const over = P.map((v, i) => [v[0] + lift * M[i][0], v[1] + lift * M[i][1], v[2] + lift * M[i][2]]);
        if (r) {
          const a = pts.at(-1),
            b = over[0],
            w = runs[r][0].fly,
            d = Math.hypot(b[0] - a.x, b[2] - a.z),
            up = b[1] - a.y,
            level = Math.hypot(w[0], w[2]),
            rise = Math.max(-2, Math.min(2, level > 0.05 ? w[1] / level : Math.sign(w[1]) * 2)) * d,
            most = Math.min(rise, up + 4 + d * 0.3), // no higher than a car would go
            steps = Math.ceil(Math.hypot(d, up));
          for (let s = 1; s < steps; s++) {
            const f = s / steps;
            push([a.x + (b[0] - a.x) * f, a.y + most * f + (up - most) * f * f, a.z + (b[2] - a.z) * f], true);
          }
        }
        for (const v of over) push(v, false);
      });
      // Through the air low over road, within a tile of it, is on the road.
      for (const p of pts) {
        if (!p.air) continue;
        const x = Math.floor(p.x),
          y = Math.floor(p.y - 0.3),
          z = Math.floor(p.z);
        for (let dx = -1; dx <= 1 && p.air; dx++) for (let dz = -1; dz <= 1 && p.air; dz++) for (let dy = -2; dy <= 0 && p.air; dy++) if (road.has(K(x + dx, y + dy, z + dz))) p.air = false;
      }
      // Evenly, a tile apart.
      const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        for (;;) {
          const a = out.at(-1),
            b = pts[i],
            d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
          if (d < 1.001) break;
          const f = 1.001 / d;
          out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, air: b.air });
        }
      }
      return out;
    }

    // Resampled every tile along the line, with headings, curvature, turns and straights.
    const SIGHT = 28; // tiles of road the driver should see ahead through a corner: a good second at racing speed
    // The middle of the finish the drive ends at (parts side by side are one), and the way one drives through it. Null where it isn't straight.
    function finishMiddle(T, e) {
      if (!e || Math.max(Math.abs(e.hx), Math.abs(e.hz)) < 0.9) return null;
      const along = Math.abs(e.hx) > Math.abs(e.hz) ? 0 : 2, // the axis one drives along
        ranges = T.finishes.map((i) => {
          const tiles = worldTiles(T.parts[i]);
          return [0, 1, 2].map((a) => [Math.min(...tiles.map((t) => t[a])), Math.max(...tiles.map((t) => t[a])) + 1]);
        }),
        off = (R) => Math.hypot(...[e.x, e.y, e.z].map((v, a) => Math.max(R[a][0] - v, 0, v - R[a][1]))),
        first = ranges.reduce((m, R) => (!m || off(R) < off(m) ? R : m), null);
      if (!first || off(first) > 8) return null;
      const wide = [...first[2 - along]];
      for (let more = true; more; ) {
        more = false;
        for (const R of ranges) {
          const [lo, hi] = R[2 - along];
          if (R[1][0] != first[1][0] || Math.abs(R[along][0] - first[along][0]) > 1 || lo > wide[1] || hi < wide[0] || (lo >= wide[0] && hi <= wide[1])) continue;
          (wide[0] = Math.min(wide[0], lo)), (wide[1] = Math.max(wide[1], hi)), (more = wide[1] - wide[0] < 40);
        }
      }
      const mid = (wide[0] + wide[1]) / 2;
      return along ? { x: mid, z: e.z, hx: 0, hz: Math.sign(e.hz) } : { x: e.x, z: mid, hx: Math.sign(e.hx), hz: 0 };
    }
    function analyseLine(line) {
      const S = [];
      let s = 0;
      for (let i = 0; i < line.length; i++) {
        const p = line[i];
        if (S.length) {
          const q = S[S.length - 1];
          const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
          if (d < 1) continue;
          // Long gaps (a respawn, a teleport) are filled in so the tube has no holes; air keeps its mark.
          const n = Math.min(80, Math.floor(d));
          for (let k = 1; k < n; k++) {
            const f = k / n;
            S.push({ x: q.x + (p.x - q.x) * f, y: q.y + (p.y - q.y) * f, z: q.z + (p.z - q.z) * f, air: p.air || q.air, s: (s += d / n) });
          }
          s += d / n;
        }
        S.push({ x: p.x, y: p.y, z: p.z, air: p.air, s, v: p.v });
      }
      const n = S.length;
      for (let i = 0; i < n; i++) {
        let a = Math.max(0, i - 2),
          b = Math.min(n - 1, i + 2);
        let hx = S[b].x - S[a].x,
          hz = S[b].z - S[a].z;
        const l = Math.hypot(hx, hz);
        if (l < 0.3 && i) (hx = S[i - 1].hx), (hz = S[i - 1].hz);
        else (hx /= l || 1), (hz /= l || 1);
        S[i].hx = hx;
        S[i].hz = hz;
      }
      // Unwrapped heading and curvature (radians per tile; negative turns left).
      let prev = null;
      for (const p of S) {
        let th = Math.atan2(p.hz, p.hx);
        if (prev != null) while (th - prev > Math.PI) th -= 2 * Math.PI;
        if (prev != null) while (th - prev < -Math.PI) th += 2 * Math.PI;
        p.th = prev = th;
      }
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 3),
          b = Math.min(n - 1, i + 3);
        S[i].k = b > a ? (S[b].th - S[a].th) / Math.max(1, S[b].s - S[a].s) : 0;
      }
      const turns = [];
      for (let i = 0; i < n; ) {
        if (Math.abs(S[i].k) < 0.03 || S[i].air) {
          i++;
          continue;
        }
        const sign = Math.sign(S[i].k);
        let j = i;
        while (j + 1 < n && (Math.sign(S[j + 1].k) == sign && Math.abs(S[j + 1].k) >= 0.012) && !S[j + 1].air) j++;
        const a = Math.max(0, i - 2),
          b = Math.min(n - 1, j + 2);
        const angle = S[b].th - S[a].th;
        if (Math.abs(angle) >= (30 * Math.PI) / 180) {
          let apex = i;
          for (let m = i; m <= j; m++) if (Math.abs(S[m].k) > Math.abs(S[apex].k)) apex = m;
          turns.push({ i0: a, i1: b, apex, angle, left: angle < 0, radius: (S[b].s - S[a].s) / Math.abs(angle) });
        }
        i = j + 1;
      }
      const straights = [];
      for (let i = 0; i < n; ) {
        if (Math.abs(S[i].k) >= 0.012 || S[i].air) {
          i++;
          continue;
        }
        let j = i;
        while (j + 1 < n && Math.abs(S[j + 1].k) < 0.012 && !S[j + 1].air) j++;
        if (j - i >= 16) straights.push({ i0: i, i1: j });
        i = j + 1;
      }
      return { S, turns, straights };
    }

    // ==== decorating ==================================================================================================
    // opts: {theme, scene: 'any' | 'wild' | 'town' | 'old', blocks: 'all' | 'stock' (none of ours), amount: 0.5..1.6, seed, run: [{x,y,z,v}] world units,
    //        land: 'all' | 'stock' (the ground from the game's own blocks only; always so with blocks 'stock'), terrain: 'smooth' | 'blocky',
    //        precision: 0 low, 1 medium, 2 high (when not given), 3 ultra high: how finely the same map is worked out,
    //        partial: the run did not finish, island: 16 (higher road gets an island),
    //        area: {x0, x1, z0, z1} tiles, both ends included (only what stands in it is returned),
    //        road: true when the road is to be painted to match, banner: true when the checkpoints' banners are to be (never with
    //        blocks 'stock': the main game has no such checkpoints), env: the track's environment (0 summer, 1 winter, 2 desert),
    //        progress(share 0..1, text): called at every real step, with what is being made in plain words,
    //        keep: groups of an earlier result to keep (see below), each with its exact parts}
    // Returns {add: [parts], placed, stats, groups}, with opts.road or opts.banner also paint: the track's own parts that take another
    // colour, [{id, x, y, z, rot, axis, was, color}]. groups: the map's main things, from land.groups?.() in
    // tm_autodeco_land.js, which gives {kind, label?, ground, kept?, parts: the very objects it gave to add()}. Here each
    // gets only its parts that are really in add, and their box of tiles {x0, y0, z0, x1, y1, z1}, both ends included.
    // Whether a part stands in an area: by the middle of its tiles.
    function inArea(p, a) {
      if (!a) return true;
      const ts = worldTiles(p);
      let x = 0,
        z = 0;
      for (const t of ts) (x += t[0] + 0.5), (z += t[2] + 0.5);
      (x /= ts.length), (z /= ts.length);
      return x >= a.x0 && x < a.x1 + 1 && z >= a.z0 && z < a.z1 + 1;
    }
    // The box of tiles these parts fill, both ends included.
    function boxOf(ps) {
      const b = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity };
      for (const p of ps)
        for (const [x, y, z] of worldTiles(p)) {
          (b.x0 = Math.min(b.x0, x)), (b.y0 = Math.min(b.y0, y)), (b.z0 = Math.min(b.z0, z));
          (b.x1 = Math.max(b.x1, x)), (b.y1 = Math.max(b.y1, y)), (b.z1 = Math.max(b.z1, z));
        }
      return b;
    }
    // The space a car needs over a tile of road and beside it.
    function overRoad(x, y, z, into) {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy <= 3; dy++) into.add(K(x + dx, y + dy, z + dz));
    }
    // Hills are hollow: a block with other blocks against every tile of it, or the floor under it, is seen by nobody.
    // Leaving out all of those at once opens nothing, since none of them touches a tile that is in the open.
    function hollow(add) {
      const full = (p) => p.id == S.Block && onSteps(p) && !(p.rot % 1),
        solid = new KeySet();
      for (const p of add) if (full(p)) someTile(p, (k) => void solid.add(k));
      // A tile's neighbours along x, z and up are 67108864, 8192 and 1 away in its number.
      const open = (k) => {
        const y = (k % 8192) - 1024;
        return (y >= 0 && (!solid.has(k + 67108864) || !solid.has(k - 67108864) || !solid.has(k + 8192) || !solid.has(k - 8192))) || (y >= -1 && !solid.has(k + 1)) || (y >= 1 && !solid.has(k - 1));
      };
      return add.filter((p) => !full(p) || someTile(p, open));
    }

    // Without what hangs in the air: parts that touch (tile beside tile, corners too) neither the floor nor the track's own
    // parts, nor anything that does, itself or by way of others. air: what is meant to float.
    function standing(ps, T, air) {
      const first = new KeyMap(), // tile -> one of the parts there
        up = new Int32Array(ps.length + 1), // parts that hang together have one root; number 0 is what stands
        root0 = (i) => {
          while (up[i] != i) i = up[i] = up[up[i]];
          return i;
        },
        join = (a, b) => void ((a = root0(a)), (b = root0(b)), a < b ? (up[b] = a) : (up[a] = b)),
        near = []; // the 26 tiles round one
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) if (a || b || c) near.push((a * 8192 + c) * 8192 + b);
      const half = near.filter((d) => d > 0);
      up.forEach((_, i) => (up[i] = i));
      const tilesOf = ps.map((p) => {
        const ks = [];
        someTile(p, (k) => void ks.push(k));
        return ks;
      });
      ps.forEach((p, i) => {
        if (air?.has(p)) join(0, i + 1);
        for (const k of tilesOf[i]) {
          if ((k % 8192) - 1024 <= 0) join(0, i + 1);
          const o = first.get(k);
          if (o === undefined) first.set(k, i + 1);
          else join(o, i + 1);
        }
      });
      ps.forEach((p, i) => {
        for (const k of tilesOf[i]) {
          for (const d of half) {
            const o = first.get(k + d);
            if (o !== undefined && up[o] != up[i + 1]) join(o, i + 1);
          }
          if (root0(i + 1) && (T.occ.has(k) || near.some((d) => T.occ.has(k + d)))) join(0, i + 1);
        }
      });
      return ps.filter((p, i) => !root0(i + 1));
    }

    // ---- the road's colour ----
    // Road knows the seasons' colours only: grey (summer's), blue (winter's) and sand brown (the desert's).
    const STONE = C.Summer,
      EARTH = C.Desert;
    // Green land: stone where people have built, earth everywhere else. Snow: stone, it stands off best. Desert: sand brown, a
    // grey road through sandstone looks like a motorway; the darker deck and its edge lines still show where it goes.
    const roadColour = (built, ground) => (ground == C.Desert ? EARTH : built || ground == C.Winter ? STONE : EARTH);
    // Where the route goes through the scene's village or past its castle, as stretches {i0, i1} of the line S. A road only
    // changes at a gate or where a corner begins or ends, and where a single narrow piece joins the next there (cuts: the
    // samples where one begins). A stretch that has no such place at both its ends is left out. most: whether they are more than
    // half of the route, for when it can only be one colour.
    function builtUp(S, cuts, placed, story) {
      const APART = 30, // tiles: a shorter stretch or gap would look like a patch
        big = new Set(['castle', 'pyramid']),
        homes = placed.filter((p) => [...(story.main ?? []), ...(story.town ?? [])].includes(p.name) && !root.TM.autodecoBuilds.BEASTS[p.name]);
      let list = [];
      S.forEach((p, i) => {
        const by = homes.filter((h) => Math.hypot(h.x - p.x, h.z - p.z) <= (big.has(h.name) ? 54 : 24));
        if (!by.length) return;
        if (!list.length || i - list.at(-1).i1 > APART) list.push({ i0: i, i1: i, by: new Set() });
        list.at(-1).i1 = i;
        for (const h of by) list.at(-1).by.add(h);
      });
      // One house on its own is no village.
      list = list.filter(({ by }) => by.size > 1 || [...by].some((h) => big.has(h.name)));
      const most = list.reduce((n, q) => n + q.i1 - q.i0, 0) > S.length / 2;
      // The best place to change near i, rather further out (way: -1 back, 1 on) than further in.
      const change = (i, way) => {
        let best = null,
          least = Infinity;
        for (const c of cuts) {
          const d = (c - i) * way,
            cost = d < 0 ? -3 * d : d;
          if (d > -20 && d < 60 && cost < least) (best = c), (least = cost);
        }
        return best;
      };
      const out = [];
      for (const { i0, i1 } of list) {
        let from = i0 < APART ? 0 : change(i0, -1),
          to = i1 > S.length - APART ? S.length : change(i1 + 1, 1);
        if (from != null && from < APART) from = 0;
        if (to > S.length - APART) to = S.length;
        if (from == null || to == null || to - from < APART) continue;
        if (out.length && from - out.at(-1).i1 < APART) out.at(-1).i1 = to - 1;
        else out.push({ i0: from, i1: to - 1 });
      }
      return { built: out, most };
    }
    // Whether the builder's own track stands in stone or sand: most of his blocks beside the route have such a colour, picked
    // by himself. Then its road is stone all the way.
    function inStone(T, S) {
      const near = new Set();
      for (const p of S) {
        const [x, y, z] = [p.x, p.y, p.z].map(Math.floor);
        for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (let dy = -3; dy <= 3; dy++) near.add(K(x + dx, y + dy, z + dz));
      }
      const beside = T.parts.filter((p) => !isRoad(p.id) && A.cat[p.id] != 'Sign' && worldTiles(p).some((t) => near.has(K(...t))));
      return beside.length > 40 && beside.filter((p) => p.color == C.Summer || p.color == C.Desert).length > beside.length / 2;
    }
    // The road parts the route goes over, and road joined to it. Only road in the colour that most of the route has: where the
    // builder gave some of it another one, he made something of it (water, a castle's stone, a sign, a roof).
    // season: the colour that road without one has in this track (its environment's).
    function roadPaint(T, L, placed, story, ground, season) {
      const { parts, road } = T,
        { S, turns } = L,
        TOUCH = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]],
        STEPS = [2, -2].flatMap((y) => [[0, y, 0], [1, y, 0], [-1, y, 0], [0, y, 1], [0, y, -1]]), // it goes on two layers up or down
        at = new Map(); // tile -> the road parts in it
      const look = (i) => groundOf(parts[i].color || 0) || season;
      const gate = (i) => isStart(parts[i].id) || isCheck(parts[i].id) || isFinish(parts[i].id);
      parts.forEach((p, i) => {
        if (!isRoad(p.id)) return;
        for (const t of worldTiles(p)) at.has(K(...t)) ? at.get(K(...t)).push(i) : at.set(K(...t), [i]);
      });
      // The road right under the car, else right beside it (a wall, a loop, a corner the line cuts).
      const under = S.map((p) => {
        const found = new Set(),
          [x, y, z] = [p.x, p.y, p.z].map(Math.floor);
        if (p.air) return found;
        for (const dy of [0, -1, 1, -2]) if (!found.size) for (const i of at.get(K(x, y + dy, z)) ?? []) found.add(i);
        if (!found.size) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = -2; dy <= 1; dy++) for (const i of at.get(K(x + dx, y + dy, z + dz)) ?? []) found.add(i);
        return found;
      });
      const often = new Map(); // colour -> how much of the route has it
      for (const found of under) for (const i of found) often.set(look(i), (often.get(look(i)) ?? 0) + 1);
      const main = [...often].sort((a, b) => b[1] - a[1])[0]?.[0];
      // A road's width where it runs straight: one piece of road is four tiles wide, and no wall or platform.
      const narrow = (i) => {
        const p = S[i],
          along = Math.abs(p.hx) > 0.96 ? 1 : Math.abs(p.hz) > 0.96 ? 0 : -1;
        if (along < 0 || !under[i].size || [...under[i]].some((j) => parts[j].axis || ['Plane', 'WallTrack'].includes(A.cat[parts[j].id]))) return false;
        const [x, y, z] = [p.x, p.y, p.z].map(Math.floor),
          has = (d) => [0, -1, 1].some((dy) => road.has(along ? K(x, y + dy, z + d) : K(x + d, y + dy, z)));
        let n = 1;
        for (const way of [1, -1]) for (let d = way; has(d) && n < 9; d += way) n++;
        return n <= 5;
      };
      const cuts = [];
      const bends = new Set(turns.flatMap((t) => [t.i0, t.i1]).flatMap((i) => [i - 2, i - 1, i, i + 1, i + 2]));
      for (let i = 1; i < S.length; i++) if (narrow(i - 1) && narrow(i) && ![...under[i]].some((j) => under[i - 1].has(j)) && (bends.has(i) || [...under[i - 1], ...under[i]].some(gate))) cuts.push(i);

      // reach: how far from the route joined road still belongs to it, in tiles.
      const paint = (built, reach = Infinity) => {
        const colour = new Map(), // part -> its colour
          root = new Map(), // part -> the part of the route it hangs on
          queue = [];
        const take = (i, c, from = i) => {
          if (look(i) != main && !gate(i)) return;
          if (!colour.has(i)) queue.push(i), root.set(i, from);
          if (!colour.has(i) || c == STONE) colour.set(i, c);
        };
        under.forEach((found, n) => found.forEach((i) => take(i, roadColour(built.some((q) => n >= q.i0 && n <= q.i1), ground))));
        // A gate the line did not get to (a jump it could not guess) is on the route all the same, unless its number was passed
        // or there are so many of it that they are scenery.
        const whole = built.some((q) => !q.i0 && q.i1 == S.length - 1);
        for (const g of [...T.checks, T.finishes, T.starts]) if (g.length < 9 && !g.some((i) => colour.has(i))) for (const i of g) take(i, roadColour(whole, ground));
        const route = queue.length;
        for (let h = 0; h < queue.length; h++) {
          const i = queue[h];
          if (gate(i) && root.get(i) != i) continue; // gates get stacked up as scenery: one beside the route leads no further
          const r = parts[root.get(i)],
            joins = (j) => Math.hypot(parts[j].x - r.x, parts[j].y - r.y, parts[j].z - r.z) <= reach;
          for (const [x, y, z] of worldTiles(parts[i]))
            for (const [dx, dy, dz] of [...TOUCH, ...STEPS])
              for (const j of at.get(K(x + dx, y + dy, z + dz)) ?? []) if (!colour.has(j) && joins(j)) take(j, colour.get(i), root.get(i));
        }
        // Where that takes in far more than a road, the land itself is built of road pieces: then only what is close to it.
        return reach == Infinity && colour.size > 10 * route ? paint(built, 8) : colour;
      };
      const { built, most } = inStone(T, S) ? { built: [], most: true } : builtUp(S, cuts, placed, story),
        all = most ? [{ i0: 0, i1: S.length - 1 }] : [];
      let colour = paint(built.length ? built : all);
      // The colours may meet at those places only. Where the route comes back over the same wide road they would meet across
      // it, in patches: then it is one colour all the way.
      const ends = built.flatMap((q) => [S[q.i0], S[Math.min(S.length - 1, q.i1 + 1)]]);
      const patchy = [...colour].some(
        ([i, c]) =>
          c == STONE &&
          worldTiles(parts[i]).some(([x, y, z]) => !ends.some((e) => Math.hypot(e.x - x, e.y - y, e.z - z) < 8) && TOUCH.some(([dx, dy, dz]) => (at.get(K(x + dx, y + dy, z + dz)) ?? []).some((j) => colour.get(j) == EARTH))),
      );
      if (built.length && patchy) colour = paint(all);
      const out = [];
      for (const [i, color] of colour) {
        const { id, x, y, z, rot = 0, axis = 0, color: was = 0 } = parts[i];
        // A gate in a colour of its own (stone on a sand road) only leads on. A checkpoint with a coloured banner keeps that.
        if (look(i) == main && groundOf(was) != color) out.push({ id, x, y, z, rot, axis, was, color: withBanner(color, bannerOf(was)) });
      }
      return out;
    }

    // ---- the checkpoints' banners ----
    // A checkpoint has the same yellow banner in each of the road's colours, so matching the road never changes it. Only
    // with opts.banner the route's checkpoints take a banner colour (tm_runtime.js CP_COLORS), all of them the same, over
    // the ground they have: its colours come in sets of eight, one set on the track's own ground and one each on Summer's,
    // Winter's and Desert's (cpPair).
    const BANNERS = 48, // the first of the eight
      isBanner = (c) => c >= BANNERS && c < BANNERS + 32,
      groundOf = (c) => (isBanner(c) ? Math.floor((c - BANNERS) / 8) : c), // 0: the track's own
      bannerOf = (c) => (isBanner(c) ? BANNERS + ((c - BANNERS) % 8) : 0), // 0: yellow
      withBanner = (ground, banner) => (banner ? banner + 8 * ground : ground),
      // Blue is what green land and sand have least of, and it stands off from the earth road; purple is the other side of
      // yellow and red leaves; pink is the warm spot in snow and grey stone, where blue would be ice. All of them stand off
      // from the sky (cyan does not) and are far from the finish's red (orange is not).
      BANNER = { meadow: 48, autumn: 53, winter: 54, desert: 48 };
    // road: what roadPaint gave. A gate takes one colour for both: the banner on the ground that roadPaint gave it, else on
    // its own. One in a Block colour, which no coloured banner goes with, stays as it is.
    function bannerPaint(T, S, theme, road) {
      const { parts } = T,
        near = new Set(),
        key = (p) => [p.id, p.x, p.y, p.z, p.rot || 0, p.axis || 0].join();
      for (const p of S) {
        const [x, y, z] = [p.x, p.y, p.z].map(Math.floor);
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = -3; dy <= 1; dy++) near.add(K(x + dx, y + dy, z + dz));
      }
      const out = new Map(),
        ground = new Map(road.map((p) => [key(p), p.color]));
      for (const group of T.checks) {
        let gates = group;
        if (group.length > 8) {
          // So many of one number are scenery, but for those on the route and what they are joined to.
          const at = new Map();
          for (const i of group) for (const t of worldTiles(parts[i])) at.set(K(...t), i);
          const found = new Set(group.filter((i) => worldTiles(parts[i]).some((t) => near.has(K(...t)))));
          for (const i of found) for (const [x, y, z] of worldTiles(parts[i])) for (const [dx, dy, dz] of N26) if (at.has(K(x + dx, y + dy, z + dz))) found.add(at.get(K(x + dx, y + dy, z + dz)));
          gates = [...found];
        }
        for (const i of gates) {
          const { id, x, y, z, rot = 0, axis = 0, color: was = 0 } = parts[i];
          // One that the player gave a banner of his own keeps it.
          const on = ground.get(key(parts[i])) ?? was;
          if (on <= 3) out.set(i, { id, x, y, z, rot, axis, was, color: withBanner(on, BANNER[theme]) });
        }
      }
      const taken = new Set([...out.values()].map(key));
      return [...road.filter((p) => !taken.has(key(p))), ...out.values()];
    }

    function decorate(parts, opts) {
      const work = steps(parts, opts);
      for (;;) {
        const s = work.next();
        if (s.done) return s.value;
      }
    }
    const M = 66; // tiles of land round the road: room for a castle beside it
    // About how long each step of a decoration takes, in milliseconds as measured on one computer: only how they compare
    // counts, for the loading bar. It depends on the road there is, on the land's columns, on creatures, which take long to
    // shape, and on whether the road is high enough for a place in the sky, which is made nearly whole in planning.
    function costs(parts, scene) {
      let x0 = Infinity,
        x1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity;
      for (const p of parts) if (isRoad(p.id)) (x0 = Math.min(x0, p.x)), (x1 = Math.max(x1, p.x)), (z0 = Math.min(z0, p.z)), (z1 = Math.max(z1, p.z));
      const ys = parts.filter((p) => isRoad(p.id)).map((p) => p.y).sort((a, b) => a - b),
        sky = ys[ys.length >> 2] > 30,
        each = ys.length / 1000,
        land = Math.max(5, ((x1 - x0 + 2 * M) * (z1 - z0 + 2 * M)) / 1000 - 30);
      return [450 + 600 * each, 180, sky ? 6000 + 50 * land : { wild: 400, town: 1100, old: 1000 }[scene] ?? 1700, 60 + 40 * each, 850 + 8 * land, 200 + 4 * land, sky ? 900 : { wild: 3000, town: 2000, old: 1500 }[scene] ?? 2500, 450 + 4 * land];
    }
    // The same, stopping between its steps, so that a page that has to do it itself can draw meanwhile.
    // opts.prompt: the player's own words. A season they name goes before opts.theme.
    function* steps(parts, opts = {}) {
      // stage: the next step begins. tell: how far it is in that step. count: the same from work that is counted here, for
      // as long as the land does not tell it itself (heard).
      const cost = opts.progress ? costs(parts, opts.scene) : [],
        whole = cost.reduce((a, b) => a + b, 0);
      let from = 0,
        to = 0,
        said = '',
        heard = false;
      const tell = (share, text = said) => opts.progress?.(from + (to - from) * Math.min(1, Math.max(0, share)), (said = text));
      const count = (share, text) => heard || tell(share, text);
      const stage = (text) => {
        from = to;
        to += (cost.shift() ?? 0) / (whole || 1);
        heard = false;
        tell(0, text);
      };
      yield stage('Reading the road');
      const wish = opts.prompt?.trim() ? root.TM.autodecoPrompt.read(opts.prompt) : null;
      if (wish?.empty) return { add: [], message: 'You asked for nothing, so nothing was built. An earlier decoration goes with Remove.', stats: {} };
      if (wish?.theme) opts = { ...opts, theme: wish.theme };
      else if (wish?.leafy && opts.theme == 'desert') opts = { ...opts, theme: 'meadow' };
      if (wish?.blocky && opts.terrain == 'smooth') opts = { ...opts, terrain: 'blocky' };
      if (wish?.light) opts = { ...opts, amount: Math.min(opts.amount ?? 1, 0.55) };
      const rules = wish?.heard.length ? root.TM.autodecoRules?.make(wish, THEMES[opts.theme] ? opts.theme : 'meadow', opts.seed ?? 1, opts.prompt) ?? null : null; // what was typed, kept (tm_autodeco_rules.js)
      const theme = rules ? rules.theme(THEMES[opts.theme] ?? THEMES.meadow) : THEMES[opts.theme] ?? THEMES.meadow;
      const amount = opts.amount ?? 1,
        precision = Math.min(3, Math.max(0, Math.round(opts.precision ?? 2))); // 0 low to 3 ultra high: how finely it is worked out
      const r = rng(opts.seed ?? 1);
      const T = readTrack(parts);
      const out = [];
      if (!T.roadTiles.length) return { add: [], message: 'No road to decorate around.', stats: {} };
      const drove = !!opts.run && opts.run.length > 10;
      // A run that did not finish still keeps the space it went through clear, but the route is the road's.
      const runLine = drove && !opts.partial ? lineFromRun(T, opts.run) : null;
      const L = analyseLine(runLine ?? lineFromTrack(T));
      const { S } = L;
      if (rules) rules.goal(finishMiddle(T, S[S.length - 1]));
      // Both are guesses without a run, so what the shortest way needs stays clear as well: its jumps and its view of the corners.
      const short = runLine ? null : analyseLine(lineOverTiles(T));
      yield tell(0.7);

      // ---- keeping the driving clear ----
      // corridor: over and beside the road; under: the layer under it; tube: round the driving line.
      const corridor = new KeySet(),
        under = new KeySet(),
        tube = new KeySet(),
        tubeAir = new KeySet(),
        flown = new KeySet(); // the part of it round a jump
      for (const [x, y, z] of T.roadTiles) {
        overRoad(x, y, z, corridor);
        under.add(K(x, y - 1, z));
      }
      for (const p of short ? [...S, ...short.S.filter((p) => p.air)] : S) {
        const rad = p.air ? 3 : 2,
          y0 = Math.floor(p.y) - (p.air ? 3 : 1),
          y1 = Math.floor(p.y) + 3;
        const cx = Math.floor(p.x),
          cz = Math.floor(p.z);
        for (let dx = -rad; dx <= rad; dx++)
          for (let dz = -rad; dz <= rad; dz++) {
            if (dx * dx + dz * dz > rad * rad + 1) continue;
            for (let y = y0; y <= y1; y++) {
              tube.add(K(cx + dx, y, cz + dz));
              // Ground may follow the deck right under a car on the road, never into the space it drives or flies in.
              if (p.air || y > Math.floor(p.y)) tubeAir.add(K(cx + dx, y, cz + dz));
              if (p.air) flown.add(K(cx + dx, y, cz + dz));
            }
          }
      }
      // driven: the tiles the car's body went through on the Test run. Nothing is ever added in them, under a deck or not.
      // On a deck it reaches just under its middle (the wheels stand on it), off one all round it. A tile of the track is
      // not always deck (a straight's is narrower than its tiles), so on a flat piece it must also be at ride height and
      // going level (a car falling past the edge comes through that height too).
      const driven = new KeySet();
      if (drove) {
        const BODY = 1.6, // units from the car's middle
          RIDE = 0.45; // the most the middle sits over its layer on a flat deck (0.21 of deck, about 0.1 over that)
        const slanted = new KeySet();
        for (const p of parts) {
          if (!isRoad(p.id)) continue;
          const ts = worldTiles(p),
            y0 = ts[0][1];
          if (!onSteps(p) || ts.some((t) => t[1] != y0) || A.twins[p.id]?.some((t) => /Slope/.test(STOCK_NAME[t[0]]))) for (const [x, y, z] of ts) slanted.add(K(x, y, z));
        }
        for (let i = 0; i < opts.run.length; i++) {
          const a = opts.run[i],
            b = opts.run[i + 1] ?? a,
            len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z),
            steps = len > 100 ? 1 : Math.max(1, Math.ceil(len / 0.8)); // over 100: a respawn, not a drive
          for (let j = 0; j < steps; j++) {
            const px = a.x + ((b.x - a.x) * j) / steps,
              py = a.y + ((b.y - a.y) * j) / steps,
              pz = a.z + ((b.z - a.z) * j) / steps,
              cx = Math.floor(px / 5),
              cz = Math.floor(pz / 5),
              here = K(cx, Math.floor(py / 5), cz),
              onDeck = (T.occ.has(here) && py - Math.floor(py / 5) * 5 <= RIDE && Math.abs(b.y - a.y) <= 0.02 + 0.02 * len) || slanted.has(here) || slanted.has(K(cx, Math.floor((py - 0.4) / 5), cz)),
              low = py - (onDeck ? 0.15 : BODY);
            for (let x = Math.floor((px - BODY) / 5); x <= Math.floor((px + BODY) / 5); x++)
              for (let z = Math.floor((pz - BODY) / 5); z <= Math.floor((pz + BODY) / 5); z++)
                for (let y = Math.floor(low / 5); y <= Math.floor((py + BODY) / 5); y++) driven.add(K(x, y, z));
          }
        }
      }
      // sight: what the driver looks through at a corner, from the game's camera (a car's length behind the car, about half
      // a layer over the road) to the road ahead, all the way to the exit. A hill, house or tree there would hide how the
      // corner goes on, so nothing of ours may stand in it.
      yield stage('Keeping the corners open');
      const sight = new KeySet();
      const views = [L, ...(short ? [short] : [])].flatMap(({ S, turns }) => turns.map((t) => [S, t]));
      for (const [n, [S, t]] of views.entries()) {
        tell(n / views.length);
        const s0 = S[t.i0].s,
          s1 = S[t.i1].s;
        for (let i = 0; i < t.i1; i++) {
          const p = S[i];
          if (p.s < s0 - SIGHT || p.air) continue;
          for (let j = i + 3; j < S.length && S[j].s < Math.min(p.s + SIGHT, s1 + 8); j++) {
            const q = S[j],
              ex = p.x - p.hx * 1.1,
              ey = p.y + 0.5,
              ez = p.z - p.hz * 1.1,
              n = Math.ceil(Math.hypot(q.x - ex, q.z - ez) * 4);
            if (q.air || q.s < s0 || Math.abs(q.y - p.y) > 6) continue;
            for (let m = 4; m < n; m++) sight.add(K(Math.floor(ex + ((q.x - ex) * m) / n), Math.floor(ey + ((q.y + 0.05 - ey) * m) / n), Math.floor(ez + ((q.z - ez) * m) / n)));
          }
        }
      }
      // Scenery may not touch these; ground pieces (under the road by design) only the track's parts and the air.
      // (Everything but sight, which the boards beside the road add to, is complete here: together in one set each.)
      const fixedGround = new KeySet(T.occ);
      for (const set of [driven, corridor, tubeAir]) set.forEach((k) => fixedGround.add(k));
      const fixedObj = new KeySet(T.occ);
      for (const set of [driven, corridor, under, tube]) set.forEach((k) => fixedObj.add(k));
      let quarter = null; // the parts of the drive that are a city (tm_autodeco_city.js): the land has no place there
      const inCity = (k) => quarter != null && quarter.has(Math.floor(k / 67108864) - 4096, (Math.floor(k / 8192) % 8192) - 4096);
      const blockedObj = (k) => fixedObj.has(k) || sight.has(k) || inCity(k);
      const blockedGround = (k) => fixedGround.has(k) || sight.has(k) || inCity(k);
      // The calm island (tm_autodeco_estate.js) goes first; it answers null for every road, map and wish it is not good at.
      const estate = root.TM.autodecoEstate?.make?.({
        T, L, runLine, opts, wish, driven, K, worldTiles, box: boxOf, tell, told: wish && root.TM.autodecoPrompt.tell(wish),
        paint: (placed, story) => {
          const paint = opts.road ? roadPaint(T, L, placed, story, theme.ground, (opts.env ?? 0) + 1) : opts.banner ? [] : null;
          return opts.banner ? bannerPaint(T, S, THEMES[opts.theme] ? opts.theme : 'meadow', paint) : paint;
        },
      });
      if (estate) return opts.progress?.(1, said), estate;
      // Under a road deck the underbody goes everywhere the car did not drive (driven). There it ignores the line's
      // air (a guessed route can call a real turn a jump) and, in the layer just under the deck, a lower road's
      // corridor beside it (fine-grid road side by side). Lower down, the corridor still keeps a road beside clear.
      const unK = (k) => [Math.floor(k / 67108864) - 4096, (k % 8192) - 1024, (Math.floor(k / 8192) % 8192) - 4096];
      const blockedUnder = (k) => {
        if (T.occ.has(k) || driven.has(k) || sight.has(k) || inCity(k)) return true;
        const [x, y, z] = unK(k),
          col = T.roadCols.get(K2(x, z));
        if (col && y < col[0]) return y < col[0] - 1 && corridor.has(k);
        return corridor.has(k) || tubeAir.has(k);
      };
      const anyGround = () => true; // the underbody may overlap ground already laid (only ground exists by then)

      const taken = new KeySet(); // tiles of everything added
      const gap = new KeySet(); // a tile round each object, kept free of other objects
      const whose = new Map(); // part -> which call of add it came with
      let adds = 0;
      const add = (all) => {
        let ps = rules ? rules.pass(all) : all;
        if (quarter) ps = ps.filter((p) => !someTile(p, inCity));
        adds++;
        for (const p of ps) {
          out.push(p);
          whose.set(p, adds);
          someTile(p, (k) => void taken.add(k));
        }
      };
      // skip(k): tiles of what was added that this may overlap anyway (scenery sinking into our own ground on a slope).
      const fits = (ps, blocked, allow = null, skip = null) => {
        // (k % 8192 under 1024: below the floor)
        for (const p of ps) if (someTile(p, (k) => k % 8192 < 1024 || (taken.has(k) && !(skip && skip(k))) || (blocked(k) && !(allow && allow.has(k))))) return false;
        return true;
      };

      // ---- distance to the road, in tiles, over the columns round the track ----
      let gx0 = Infinity,
        gx1 = -Infinity,
        gz0 = Infinity,
        gz1 = -Infinity;
      for (const [x, , z] of T.roadTiles) (gx0 = Math.min(gx0, x)), (gx1 = Math.max(gx1, x)), (gz0 = Math.min(gz0, z)), (gz1 = Math.max(gz1, z));
      (gx0 -= M), (gx1 += M), (gz0 -= M), (gz1 += M);
      const GW = gx1 - gx0 + 1,
        GH = gz1 - gz0 + 1;
      const dist = new Float32Array(GW * GH).fill(1e9);
      const near = new Int16Array(GW * GH); // the lowest road layer of the nearest road column
      for (const [c, [lo]] of T.roadCols) {
        const x = Math.floor(c / 8192) - 4096,
          z = (c % 8192) - 4096;
        dist[(z - gz0) * GW + (x - gx0)] = 0;
        near[(z - gz0) * GW + (x - gx0)] = lo;
      }
      for (let pass = 0; pass < 2; pass++) {
        const fw = pass == 0;
        for (let zi = fw ? 0 : GH - 1; fw ? zi < GH : zi >= 0; zi += fw ? 1 : -1)
          for (let xi = fw ? 0 : GW - 1; fw ? xi < GW : xi >= 0; xi += fw ? 1 : -1) {
            const i = zi * GW + xi;
            let d = dist[i];
            const s = fw ? -1 : 1;
            const x2 = xi + s,
              z2 = zi + s,
              x3 = xi - s;
            const look = (q, w) => {
              if (dist[q] + w < d) (d = dist[q] + w), (near[i] = near[q]);
            };
            if (x2 >= 0 && x2 < GW) look(zi * GW + x2, 1);
            if (z2 >= 0 && z2 < GH) {
              look(z2 * GW + xi, 1);
              if (x2 >= 0 && x2 < GW) look(z2 * GW + x2, 1.414);
              if (x3 >= 0 && x3 < GW) look(z2 * GW + x3, 1.414);
            }
            dist[i] = d;
          }
      }
      const gi = (x, z) => {
        const xi = Math.floor(x) - gx0,
          zi = Math.floor(z) - gz0;
        return xi < 0 || zi < 0 || xi >= GW || zi >= GH ? -1 : zi * GW + xi;
      };
      const roadDist = (x, z) => (gi(x, z) < 0 ? 99 : dist[gi(x, z)]);
      const roadLayerNear = (x, z) => (gi(x, z) < 0 ? 999 : near[gi(x, z)]);
      const placed = []; // what stands where, and why
      const called = new Map(); // with rules: call of add -> the name of what came with it
      if (rules) {
        // What was refused goes again as soon as it gets its name, whoever built it. (Only what came with this name.)
        let named = 0;
        // Hidden, or the worker could not send the list back: a function cannot be copied.
        Object.defineProperty(placed, 'push', { value: (e) => {
          e.name = rules.said(e.name);
          const fits = e.why == 'kept from the map before' || rules.enter(e.name);
          if (fits) (placed[placed.length] = e), called.has(adds) || called.set(adds, e.name);
          if (fits && adds > named && rules.falls(e.name)) {
            // (Ruins: the house once more without its upper part.)
            const ps = [];
            while (out.length && whose.get(out.at(-1)) == adds) ps.unshift(out.pop());
            out.push(...rules.wreck(ps, worldTiles));
          }
          if (!fits && adds > named) while (out.length && whose.get(out.at(-1)) == adds) out.pop();
          named = adds;
          return placed.length;
        } });
      }
      const slopeTop = new KeyMap(); // column -> the low edge of the slope piece there (natural things may stand on it)
      // ==== ground ====================================================================================================
      // The underbody, always: every road piece gets the stock block whose top follows its deck right under it, filled
      // down to the floor and widened a cell beside the road, and the ground then slopes back down to the floor all
      // round, two layers a cell, like an embankment. Road high in the air (over ISLAND layers) gets a floating island
      // as its underbody instead of a mountain to the floor. Pieces with no matching block (banked turns) get a level
      // plinth under their low edge; loops and wall rides are left as they are.
      // starts higher when the whole track stays under 30: a road up there is a mountain road.
      const stock = opts.blocks == 'stock',
        stockLand = stock || opts.land == 'stock';
      const tallest = Math.max(0, ...[...T.roadCols.values()].map((q) => q[0]));
      const ISLAND = opts.island ?? (tallest <= 30 ? Math.max(16, tallest) : 16);
      // What goes under a road part when our own blocks may be used in the ground (tools/autodeco/twins.js fits), if anything.
      const fitUnder = (id) => (stockLand ? null : A.fits?.[0][A.fits[1][id]] ?? null);
      const isOurs = (list) => !!list && list.some((q) => !isStock(q[0]));
      const groundTop = new KeyMap(); // column -> layer objects can stand on (flat ground only)
      // What the land keeps clear for the corners, and the floor under the slopes laid beside road here: it knows those from
      // groundTop only where they stand on something, and would close them in with whole blocks up to the deck.
      const landSight = new Set(sight);
      // A modern city is made whole by tm_autodeco_city.js, its ground too: none of the land's steps follow.
      const cityName = opts.city ?? (rules ? root.TM.autodecoRules.cityOf(wish) : wish?.city) ?? null;
      if (cityName) {
        yield stage('Planning the city');
        // (A holiday has its places first: see cityFeast in tm_autodeco_rules.js.)
        const party = rules?.cityFeast({ S, K, stock: stockLand, add, blocked: blockedObj, roadDist, worldTiles, placed, inside: (x0, z0, x1, z1) => x0 > gx0 + 1 && z0 > gz0 + 1 && x1 < gx0 + GW - 1 && z1 < gz0 + GH - 1 }) ?? new Set();
        const town = root.TM.autodecoCity.plan({
          city: cityName, no: opts.no ?? rules?.no ?? wish?.no, amount: party.size ? Math.min(amount, 0.8) * 0.8 : amount, precision, progress: (share, text) => ((heard = true), tell(share, text)), track: parts,
          r, T, S, L, themeName: THEMES[opts.theme] ? opts.theme : 'meadow', K, K2, turnPart, move, worldTiles, add, taken, roadDist,
          grid: { x0: gx0, z0: gz0, w: GW, h: GH, dist, near }, ...(party.size ? { blockedGround: (k) => party.has(k) || blockedGround(k), blockedObj: (k) => party.has(k) || blockedObj(k) } : { blockedGround, blockedObj }), kept: [T.occ, driven, corridor, under, tube, sight, ...(party.size ? [party] : [])], driven, corridor, placed, one, stock, WATER: BE.has(2307) && !stockLand ? 2307 : null,
        });
        const seen = new Set(parts.map((p) => [p.id, p.x, p.y, p.z, p.rot || 0, p.axis || 0].join())),
          mine = out.filter((p) => {
            const k = [p.id, p.x, p.y, p.z, p.rot || 0, p.axis || 0].join();
            return !seen.has(k) && seen.add(k) && inArea(p, opts.area);
          }),
          shown = hollow(mine);
        opts.progress?.(1, said);
        const told = (s) => (party.size ? { ...s, builtText: rules.partyText(placed, s.builtText) } : s);
        return { add: shown, things: shown.map((p) => whose.get(p)), placed, groups: [], stats: told({ parts: shown.length, line: runLine ? 'run' : 'road', story: town.story.name, city: town.stats, ...(rules ? rules.cityReport({ parts: shown, placed, towers: town.stats.towers ?? 0 }) : {}), ...(wish ? root.TM.autodecoPrompt.tell(wish.city || !rules ? wish : Object.assign(wish, { city: cityName })) : {}) }) };
      }
      if (wish?.cities?.length) {
        yield stage('Planning the city');
        quarter = root.TM.autodecoCity.quarters({
          amount, precision, progress: null, track: parts, r: rng((opts.seed ?? 1) * 31 + 7), T, S, L, themeName: THEMES[opts.theme] ? opts.theme : 'meadow', K, K2, turnPart, move, worldTiles, taken, roadDist,
          grid: { x0: gx0, z0: gz0, w: GW, h: GH, dist, near }, blockedGround, blockedObj, kept: [T.occ, driven, corridor, under, tube, sight], driven, corridor, one, stock, WATER: BE.has(2307) && !stockLand ? 2307 : null,
        }, wish.cities);
      }
      // What the map is to be (tm_autodeco_land.js): its scene, bridges, water and sites, before any earth is laid.
      // It and the land's other steps may call progress(share 0..1 of that step, text) as they go. Until they do, the
      // builds made in planning are counted, and the tiles looked at in shaping the land (about 24 for each column).
      yield stage('Planning the place');
      const builds = root.TM.autodecoBuilds,
        make = builds.make;
      let made = 0,
        looks = 0;
      const progress = (share, text) => {
        heard = true;
        tell(share, text);
      };
      const looked = (k) => {
        if (shaping && !(++looks % 4096)) count(Math.min(0.97, looks / (24 * GW * GH)));
        return blockedGround(k);
      };
      let shaping = false,
        land;
      builds.make = function (kind) {
        count(1 - Math.exp(-made++ / 7), 'Planning the place: ' + String(kind).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase());
        return make.apply(this, arguments);
      };
      try {
        land = root.TM.autodecoLand.plan({
          progress, keep: opts.keep ?? null,
          r, T, S, L, theme, themeName: THEMES[opts.theme] ? opts.theme : 'meadow', amount, precision, scene: opts.scene, wish: wish?.heard.length ? wish : null, rules, K, K2, turnPart, move, tiles, worldTiles, add, taken, roadDist, roadLayerNear,
          grid: { x0: gx0, z0: gz0, w: GW, h: GH, dist, near }, blockedGround: looked, blockedObj, sight: landSight, look: sight, driven, corridor, flown, out, groundTop, slopeTop, placed, o, one, ISLAND, WATER: BE.has(2307) && !stockLand ? 2307 : null, stock, stockLand, terrain: opts.terrain, edge: opts.edge, area: opts.area,
        });
      } finally {
        builds.make = make;
      }
      // Terrain lives on 4-tile lattices, one per grid phase the road uses (pieces placed on the fine grid get their own),
      // each with vertex heights in layers; a cell's four corner heights choose its piece.
      const lats = new Map();
      const mod4 = (v) => ((v % 4) + 4) % 4;
      const latOf = (cx, cz) => {
        const k = mod4(cx) * 4 + mod4(cz);
        if (!lats.has(k)) lats.set(k, { px: mod4(cx), pz: mod4(cz), V: new Map(), VF: new Map(), fixedV: new Set(), fixedCells: new Set() });
        return lats.get(k);
      };
      const phase = new Map();
      for (const p of parts) {
        if (!isRoad(p.id)) continue;
        const k = mod4(Math.floor(p.x)) * 4 + mod4(Math.floor(p.z));
        phase.set(k, (phase.get(k) ?? 0) + 1);
      }
      const mainPhase = [...phase.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
      const PX = Math.floor(mainPhase / 4),
        PZ = mainPhase % 4;
      const vkey = (x, z) => K2(x, z);
      // Corner heights of the ground pieces, at rot 0, relative to the piece's layer: [dx, dz, NW, NE, SE, SW] per cell.
      const PROFILE = {
        Block: [[0, 0, 1, 1, 1, 1]],
        BlockSlopeUp: [[0, 0, 1, 1, 0, 0]],
        BlockSlopeDown: [[0, 0, 0, 0, 1, 1]],
        BlockSlopedUp: [[0, 0, 2, 2, 0, 0]],
        BlockSlopeUpLong: [[0, 0, 0, 0, 0, 0], [0, -4, 2, 2, 0, 0]],
        BlockSlopeDownLong: [[0, 0, 2, 2, 2, 2], [0, -4, 0, 0, 2, 2]],
        BlockSlopeVerticalBottom: [[0, 0, 4, 4, 0, 0]],
        BlockSlopeToVertical: [[0, 0, 4, 4, 0, 0]],
      };
      const CORNERS = [[-2, -2], [2, -2], [2, 2], [-2, 2]];
      // A ground piece fixes the heights at its cell's corners (in its own lattice) for the slopes round it.
      function noteGround(p, floor) {
        const prof = PROFILE[STOCK_NAME[p.id]];
        if (!prof || (p.axis || 0) != 0 || (p.rot || 0) % 1) return;
        for (const [dx, dz, ...h] of prof) {
          let ox = dx,
            oz = dz;
          for (let i = 0; i < (p.rot || 0); i++) [ox, oz] = [oz, -ox];
          const cx = p.x + ox,
            cz = p.z + oz;
          const Lt = latOf(cx, cz);
          Lt.fixedCells.add(K2(cx, cz));
          CORNERS.forEach(([ax, az], c) => {
            let wx = ax,
              wz = az;
            for (let i = 0; i < (p.rot || 0); i++) [wx, wz] = [wz, -wx];
            const k = vkey(cx + wx, cz + wz);
            Lt.V.set(k, Math.max(Lt.V.get(k) ?? -1, p.y + h[c]));
            Lt.VF.set(k, Math.min(Lt.VF.get(k) ?? Infinity, floor));
            Lt.fixedV.add(k);
          });
          if (STOCK_NAME[p.id] == 'Block') for (let x = cx - 2; x < cx + 2; x++) for (let z = cz - 2; z < cz + 2; z++) if (!T.roadCols.has(K2(x, z))) groundTop.set(K2(x, z), Math.max(groundTop.get(K2(x, z)) ?? 0, p.y + 1));
        }
      }
      // Solid ground under a piece down to the floor; a floating island also gets a ragged rock underside.
      const fillUnder = (p, floor) => {
        const lowest = Math.min(...worldTiles(p).map((t) => t[1]));
        const cells = new Set();
        for (const [x, , z] of worldTiles(p)) cells.add(K2(p.x + 4 * Math.floor((x - p.x + 2) / 4), p.z + 4 * Math.floor((z - p.z + 2) / 4)));
        for (const c of cells) {
          const cx = Math.floor(c / 8192) - 4096,
            cz = (c % 8192) - 4096;
          let y = lowest - 1;
          for (; y >= floor; y--) {
            const b = o('Block', cx, y, cz, 0, 0, theme.rock); // grass on top, rock under it
            if (!fits([b], blockedUnder)) break;
            add([b]);
          }
          if (floor > 0 && y < floor)
            for (let d = 1; d <= 3 && r() < 0.62 - d * 0.14; d++) {
              const b = o(d == 3 ? 'BlockSlopedUpOuterCorner' : 'Block', cx, floor - d - (d == 3 ? 1 : 0), cz, r.int(0, 3), d == 3 ? 1 : 0, theme.rock);
              if (!fits([b], blockedGround)) break;
              add([b]);
            }
        }
      };

      // ---- our own blocks under road, and the earth beside a bank ----
      const banks = []; // blocks laid under a banked or climbing deck, for the earth beside them: {piece, road: the part's number}
      const bankSide = []; // that earth: {piece, base}
      const roadTop = new Map(); // road part -> Map column -> how high its deck is there, in layers
      const deckOf = (i) => {
        let m = roadTop.get(i);
        if (m) return m;
        roadTop.set(i, (m = new Map()));
        const p = parts[i];
        if ((p.axis || 0) == 0 && !((p.rot || 0) % 1))
          for (const [b, ox, dy, oz, rr] of fitUnder(p.id) ?? A.twins[p.id] ?? []) {
            const q = turnPart({ id: b, x: p.x + ox, y: p.y + dy, z: p.z + oz, rot: rr, axis: 0 }, p.rot || 0, p.x, p.z);
            for (const [x, z, h] of tops(b, q.rot)) {
              const c = K2(x + q.x, z + q.z);
              m.set(c, Math.max(m.get(c) ?? -1e9, q.y + h));
            }
          }
        return m;
      };
      // The corners' view again (see sight) with the heights the decks really have: tile -> its lowest line of sight. What the
      // road itself hides, a climb or a bank in between, no ground beside it hides any more.
      let view = null;
      const lookOver = () => {
        view = new Map();
        const eyes = new Map(); // point of the route -> how high the deck is there
        const deckAt = (p) => {
          let h = eyes.get(p);
          if (h !== undefined) return h;
          const x = Math.floor(p.x),
            y = Math.floor(p.y),
            z = Math.floor(p.z);
          h = p.y;
          let least = 2;
          for (let l = y - 2; l <= y + 2; l++) {
            const i = T.road.get(K(x, l, z)),
              d = i === undefined ? undefined : deckOf(i).get(K2(x, z));
            if (d !== undefined && Math.abs(d - p.y) < least) (least = Math.abs(d - p.y)), (h = d);
          }
          eyes.set(p, h);
          return h;
        };
        for (const [S, t] of views) {
          const s0 = S[t.i0].s,
            s1 = S[t.i1].s;
          for (let i = 0; i < t.i1; i++) {
            const p = S[i];
            if (p.s < s0 - SIGHT || p.air) continue;
            const ex = p.x - p.hx * 1.1,
              ey = deckAt(p) + 0.45,
              ez = p.z - p.hz * 1.1;
            for (let j = i + 3; j < S.length && S[j].s < Math.min(p.s + SIGHT, s1 + 8); j++) {
              const q = S[j];
              if (q.air || q.s < s0 || Math.abs(q.y - p.y) > 6) continue;
              const n = Math.ceil(Math.hypot(q.x - ex, q.z - ez) * 4),
                up = deckAt(q) + 0.1 - ey;
              const line = [];
              let shut = false;
              for (let m = 4; m < n && !shut; m++) {
                const x = Math.floor(ex + ((q.x - ex) * m) / n),
                  z = Math.floor(ez + ((q.z - ez) * m) / n),
                  h = ey + (up * m) / n;
                if (!T.roadCols.has(K2(x, z))) line.push([K(x, Math.floor(h), z), h]);
                else if (m < n - 6)
                  for (let l = Math.floor(h) - 1; l <= h + 2 && !shut; l++) {
                    const i = T.road.get(K(x, l, z));
                    shut = i !== undefined && deckOf(i).get(K2(x, z)) > h + 0.15;
                  }
              }
              if (!shut) for (const [k, h] of line) if (!(view.get(k) <= h)) view.set(k, h);
            }
          }
        }
      };
      // Whether this ground may lie here: up to the height of the deck beside it (over: a little more), but not in the track's
      // parts, where the car drove or flies, or in the room over any other road. own: tiles it may share. self: the number of
      // the road it lies under, which it was measured against. What lies beside its road stays under the corners' view too: on
      // a climb the driver looks across it from below.
      // brush: how far it may reach into that view.
      const mayLie = (piece, own, over, self = -1, brush = 0.05) => {
        if (!own && !view) lookOver();
        for (const [tx, tz, h, f] of tops(piece.id, piece.rot)) {
          const x = tx + piece.x,
            z = tz + piece.z,
            top = piece.y + h;
          for (let y = Math.floor(piece.y) + f; y < Math.ceil(top - 0.05); y++) {
            const k = K(x, y, z);
            if (y < 0) return false;
            if (!own && view.get(k) < top - brush) return false;
            if (own?.has(k)) continue;
            if (T.occ.has(k) || driven.has(k) || (flown.has(k) && !T.roadCols.has(K2(x, z)))) return false;
          }
          const decks = new Map(); // road beside it -> how high its deck gets next to this tile (on a climb the next tile is higher)
          for (let a = -1; a <= 1; a++)
            for (let b = -1; b <= 1; b++)
              for (let y = Math.floor(piece.y) + f - 3; y < top - 0.05; y++) {
                const i = T.road.get(K(x + a, y, z + b));
                if (i !== undefined && i != self) decks.set(i, Math.max(decks.get(i) ?? -1e9, y, deckOf(i).get(K2(x + a, z + b)) ?? y));
              }
          for (const h of decks.values()) if (top > h + over) return false;
          if (land.bridged(K2(x, z)) && !T.roadCols.has(K2(x, z)) && !raisedPass) return false;
        }
        return true;
      };
      const widened = new Set(); // tiles at the foot of slopes laid beside road on a mountain
      let raisedPass = false; // laying on the finished land, where the road climbs on a mountain
      // Lays one of these: its true volume counts as taken, and the columns beside the road as ground up to its foot.
      const layShaped = (piece) => {
        add([piece]);
        for (const [tx, tz, h, f] of tops(piece.id, piece.rot)) {
          const x = tx + piece.x,
            z = tz + piece.z,
            c = K2(x, z);
          for (let y = Math.floor(piece.y) + f; y < Math.ceil(piece.y + h - 0.05); y++) taken.add(K(x, y, z));
          if (T.roadCols.has(c)) continue;
          // The land goes in under it, no higher: blocks up to its own level top would lie in one plane with that.
          if (piece.y + f > 0) groundTop.set(c, Math.max(groundTop.get(c) ?? 0, piece.y + f));
          if (h > 0.05) slopeTop.set(c, piece.y + Math.floor(h));
          if (h > 0.05 && piece.y + f == 0) landSight.add(K(x, 0, z));
        }
      };
      // Down to the floor under every cell of it. The climbing curves have a stepped foot, so each cell starts at its own.
      const fillShaped = (piece, floor, own = null, self = -1) => {
        const cells = new Map(),
          bare = new Set(); // cells where it comes down to nothing: the block under it shows there, in the ground's colour
        for (const [tx, tz, h, f] of tops(piece.id, piece.rot)) {
          const c = K2(piece.x + 4 * Math.floor((tx + 2) / 4), piece.z + 4 * Math.floor((tz + 2) / 4));
          cells.set(c, Math.min(cells.get(c) ?? 1e9, piece.y + f));
          if (h < f + 0.3) bare.add(c);
        }
        for (const [c, low] of cells) {
          const cx = Math.floor(c / 8192) - 4096,
            cz = (c % 8192) - 4096;
          for (let y = low - 1; y >= floor; y--) {
            const b = o('Block', cx, y, cz, 0, 0, y == low - 1 && bare.has(c) ? piece.color : theme.rock);
            if (!fits([b], blockedUnder, null, anyGround) && !mayLie(b, own, 0.3, self)) break;
            if ([[-2, -2], [1, -2], [-2, 1], [1, 1], [0, 0]].every(([a, e]) => taken.has(K(cx + a, y, cz + e)))) {
              if (raisedPass) break; // it stands on the mountain
              continue;
            }
            add([b]);
          }
        }
        return cells;
      };
      // The pieces a bank's earth is made of, each with its high edge to the north: [part, the turn it needs, cells along
      // the edge, height along that edge tile by tile, the same at its far edge, where its origin lies from the first tile].
      const SIDES = [];
      if (!stockLand && A.fits) {
        const byName = new Map(D.parts.map((p) => [p.n, p.i]));
        for (const id of [S0.BlockSlopedUp, S0.BlockSlopeUp, ...['Short', '', 'Long'].flatMap((n) => ['L', 'R'].map((s) => byName.get('RoadKitUnderToTilt' + n + s))), byName.get('RoadKitUnderToTiltedLeft'), byName.get('RoadKitUnderToTiltedRight')]) {
          if (id == null || !A.tops[id]) continue;
          for (let rot = 0; rot < 4; rot++) {
            const list = tops(id, rot),
              xs = list.map((q) => q[0]),
              zs = list.map((q) => q[1]),
              x0 = Math.min(...xs),
              z0 = Math.min(...zs),
              long = Math.max(...xs) - x0 + 1;
            if (Math.max(...zs) - z0 != 3) continue; // four tiles deep
            const row = (z) => Array.from({ length: long }, (_, i) => list.find((q) => q[0] == x0 + i && q[1] == z)?.[2] ?? 0),
              high = row(z0),
              far = row(z0 + 3);
            if (high.reduce((a, b) => a + b, 0) - far.reduce((a, b) => a + b, 0) < 0.3 * long) continue;
            SIDES.push({ id, rot, cells: long / 4, high, far, x0, z0 });
          }
        }
        SIDES.sort((a, b) => b.cells - a.cells);
      }
      // The high side of a bank: earth that goes on from the deck's edge and runs out in a slope, as steep as the bank is.
      // Where there is no room for it the block's own side stays, a clean wall.
      const layBanks = (list, floorOf) => {
        // Where the slope under the road was laid a cell wider, or another road has its ground, there is earth already.
        const lies = (q) => tops(q.id, q.rot).some(([x, z]) => (raisedPass ? widened : taken).has(K(x + q.x, q.y, z + q.z)));
        const own = new Set(), // columns of all these blocks
          at = new Map(); // cell of a plain slope -> the way it falls
        for (const { piece } of list) for (const [x, z] of tops(piece.id, piece.rot)) own.add(K2(x + piece.x, z + piece.z));
        for (const { piece } of list) {
          const high = new Map(tops(piece.id, piece.rot).map(([x, z, h]) => [K2(x + piece.x, z + piece.z), h]));
          for (let way = 0; way < 4; way++) {
            // Turned so that this side is the south: (u, v) with v outwards.
            const [vx, vz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][way],
              [ux, uz] = [vz, -vx],
              tile = (x, z, a, b) => x * a + z * b - (a + b < 0 ? 1 : 0), // a tile's number along that way
              edge = new Map(); // line v -> [u, height at the very edge]
            for (const [c, h] of high) {
              const x = Math.floor(c / 8192) - 4096,
                z = (c % 8192) - 4096,
                n = K2(x + vx, z + vz);
              if (own.has(n) || T.roadCols.has(n)) continue;
              const back = high.get(K2(x - vx, z - vz)),
                v = tile(x, z, vx, vz);
              edge.has(v) || edge.set(v, new Map());
              edge.get(v).set(tile(x, z, ux, uz), h + (back === undefined ? 0 : (h - back) / 2));
            }
            for (const [v, row] of edge) {
              const snap = piece.x * ux + piece.z * uz; // cells begin two tiles from the block's own middle
              const starts = new Set([...row.keys()].map((u) => Math.floor((u - snap + 2) / 4) * 4 + snap - 2));
              for (const u0 of [...starts].sort((a, b) => a - b)) {
                if (row.get(u0)?.done) continue;
                const can = [];
                for (const s of SIDES)
                  for (const down of [0, 1]) {
                    let worst = 0,
                      most = 0,
                      off = 0;
                    if (down && (s.cells < 2 || piece.y < 1 || Math.max(...s.far) > 1.05)) continue;
                    for (let i = 0; i < 4 * s.cells && worst < 9; i++) {
                      const e = row.get(u0 + i);
                      if (e === undefined || typeof e != 'number') worst = 9;
                      else {
                        const d = Math.abs(e + down - 0.25 * (s.high[i] - s.far[i]) / 1.5 - s.high[i]);
                        (worst = Math.max(worst, d)), (off += d), (most = Math.max(most, e));
                      }
                    }
                    if (worst > (down ? 0.3 : 0.42) || most < 0.6) continue;
                    // One by itself, whose high end is not where the block ends or the next one begins, would stand there as a fin.
                    if (s.cells == 1 && [-1, 4].some((i) => typeof row.get(u0 + i) == 'number' && row.get(u0 + i) > 0.5 && !SIDES.some((r) => r.cells == 1 && [0, 1, 2, 3].every((k) => Math.abs((row.get(u0 + (i < 0 ? k - 4 : k + 4)) ?? 9) - 0.25 * (r.high[k] - r.far[k]) / 1.5 - r.high[k]) <= 0.42)))) continue;
                    can.push([s, off, down]);
                  }
                can.sort((a, b) => b[0].cells - a[0].cells || a[1] - b[1]);
                for (const [s, , down] of can) {
                  // Back to the map: the piece is made for the south side (way 0), and turns with it.
                  const q0 = { id: s.id, x: u0 - s.x0, y: piece.y - down, z: v + 1 - s.z0, rot: s.rot, axis: 0, color: piece.color };
                  const q = way ? turnPart(q0, way) : q0;
                  if (!mayLie(q, null, 0.3, -1, 0.3) || (down ? tops(q.id, q.rot).some(([x, z, h]) => h > 1.05 && taken.has(K(x + q.x, q.y + 1, z + q.z))) : lies(q))) continue;
                  if (raisedPass && !tops(q.id, q.rot).every(([x, z]) => q.y == 0 || taken.has(K(x + q.x, q.y - 1, z + q.z)))) continue;
                  layShaped(q);
                  if (!raisedPass) fillShaped(q, floorOf(q));
                  bankSide.push({ piece: q });
                  if (s.id == S0.BlockSlopedUp) at.set(K(q.x, q.y, q.z), { way, q });
                  for (let i = 0; i < 4 * s.cells; i++) row.set(u0 + i, { done: true });
                  break;
                }
              }
            }
          }
        }
        // Round the outside of a corner.
        const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]];
        for (const { way, q } of [...at.values()])
          for (const e of [(way + 1) % 4, (way + 3) % 4]) {
            const [dx, dz] = DIR[way],
              [ex, ez] = DIR[e],
              x = q.x + 4 * ex,
              z = q.z + 4 * ez;
            if (at.has(K(x, q.y, z)) || at.get(K(x - 4 * dx, q.y, z - 4 * dz))?.way != e) continue;
            for (let rot = 0; rot < 4; rot++) {
              const peak = tops(S0.BlockSlopedUpOuterCorner, rot).reduce((a, b) => (b[2] > a[2] ? b : a));
              if ((peak[0] + 0.5) * (dx + ex) > 0 || (peak[1] + 0.5) * (dz + ez) > 0) continue;
              const c = o('BlockSlopedUpOuterCorner', x, q.y, z, rot, 0, q.color);
              if (!mayLie(c, null, 0.3, -1, 0.3) || lies(c) || (raisedPass && !taken.has(K(x, q.y - 1, z)))) break;
              layShaped(c);
              if (!raisedPass) fillShaped(c, floorOf(c));
              bankSide.push({ piece: c });
              at.set(K(x, q.y, z), { way: -1, q: c });
              break;
            }
          }
      };
      yield stage('Putting ground under the road');
      const blockColour = new Map(); // tiles of the track's own stock blocks -> their colour
      for (const p of parts) if (BLOCK_CAT.has(p.id)) for (const [x, y, z] of worldTiles(p)) blockColour.set(K(x, y, z), p.color || 0);
      const aloft = new KeySet(); // tiles of the floating islands: nothing is filled in under them
      const islandRoad = []; // cells of road high in the air, with the layer its ground's top is at
      const widen = (piece, floor) => {
        const list = tops(piece.id, piece.rot),
          along = (piece.rot || 0) % 2 == 0,
          span = list.map((q) => q[along ? 0 : 1]);
        if (Math.max(...span) - Math.min(...span) != 3) return;
        const level = new Map();
        for (const [x, z, h] of list) {
          const u = along ? z : x;
          if (Math.abs((level.get(u) ?? h) - h) > 0.13) return;
          level.set(u, h);
        }
        for (const d of [4, -4]) {
          const q = { ...piece, x: piece.x + (along ? d : 0), z: piece.z + (along ? 0 : d) },
            there = tops(q.id, q.rot).map(([x, z, h]) => [x + q.x, z + q.z, h]);
          if (!mayLie(q, null, 0.3, -1, 0.3)) continue;
          if (!raisedPass) {
            if (there.some(([x, z]) => taken.has(K(x, q.y, z)))) continue;
          } else {
            // Beside road on a mountain the land is there already: a slope goes on it where it is no higher, and near below.
            if (there.some(([x, z]) => T.roadCols.has(K2(x, z)) || widened.has(K(x, q.y, z)))) continue;
            if (there.filter(([x, z, h]) => taken.has(K(x, q.y + Math.ceil(h), z))).length > there.length / 4) continue;
            if (!there.every(([x, z]) => q.y == 0 || [1, 2, 3, 4].some((e) => taken.has(K(x, q.y - e, z))))) continue;
            for (const [x, z] of there) widened.add(K(x, q.y, z));
            bankSide.push({ piece: q });
          }
          layShaped(q);
          fillShaped(q, raisedPass ? Math.max(0, q.y - 4) : floor);
        }
      };
      // Our own blocks go on half steps and at 45 degrees like the road. What is below them there the passes further down fill.
      const layFit = (i, p, fit, ts, floor, island) => {
        const own = new Set(ts.map(([x, y, z]) => K(x, y, z))),
          square = onSteps(p) && !((p.rot || 0) % 1);
        for (const [b, ox, dy, oz, rr] of fit) {
          if (!square && (ox || oz)) return false;
          const piece = square ? turnPart({ id: b, x: p.x + ox, y: p.y + dy, z: p.z + oz, rot: rr, axis: 0, color: theme.ground }, p.rot || 0, p.x, p.z) : { id: b, x: p.x, y: p.y + dy, z: p.z, rot: ((p.rot || 0) + rr) % 4, axis: 0, color: theme.ground };
          if (square ? !mayLie(piece, own, 1.3, i) : worldTiles(piece).some(([x, y, z]) => y < 0 || (!own.has(K(x, y, z)) && blockedUnder(K(x, y, z))))) return false;
          // In a tile with one of the track's own blocks it takes that block's colour (see below).
          for (const [x, y, z] of ts) {
            const c = blockColour.get(K(x, y, z));
            if (c === undefined) continue;
            piece.color = c;
            break;
          }
          if (!square) {
            add([piece]);
            continue;
          }
          layShaped(piece);
          banks.push({ piece, road: i });
          const cells = fillShaped(piece, raisedPass ? Math.max(0, piece.y - 8) : floor, own, i);
          if (raisedPass) {
            widen(piece, 0);
            continue;
          }
          if (island) for (const c of cells.keys()) islandRoad.push({ cx: Math.round((Math.floor(c / 8192) - 4096 - PX) / 4) * 4 + PX, cz: Math.round(((c % 8192) - 4096 - PZ) / 4) * 4 + PZ, top: piece.y });
          // As wide again on both sides where it climbs straight on, like the slopes of the game.
          if (!island) widen(piece, floor);
        }
        return true;
      };
      for (const [pi, p] of parts.entries()) {
        if (isRoad(p.id) && (p.axis || 0) == 0 && (!onSteps(p) || (p.rot || 0) % 1) && isOurs(fitUnder(p.id))) {
          const ts = worldTiles(p);
          if (!ts.some(([x, , z]) => land.bridged(K2(x, z)))) layFit(pi, p, fitUnder(p.id), ts, 0, false);
          continue;
        }
        // Stock ground only goes on whole steps: the passes below put it under road on half steps.
        if (!isRoad(p.id) || (p.axis || 0) != 0 || !onSteps(p) || (p.rot || 0) % 1) continue;
        if (worldTiles(p).some(([x, , z]) => land.bridged(K2(x, z)))) continue; // a bridge carries it
        const ts = worldTiles(p);
        const lowest = Math.min(...ts.map((t) => t[1])),
          highest = Math.max(...ts.map((t) => t[1]));
        const island = lowest > ISLAND;
        const floor = island ? lowest - 3 : 0;
        const fit = fitUnder(p.id);
        if (isOurs(fit) && layFit(pi, p, fit, ts, floor, island)) continue;
        const tw = (fit && !isOurs(fit) && fit) || A.twins[p.id];
        if (!stockLand && tw?.some((q) => q[0] == S0.BlockSlopedUp)) banks.tilted = (banks.tilted ?? []).concat(pi);
        if (!tw) {
          // No block follows this deck: a level plinth under its low edge, for pieces no more than two layers high.
          if (lowest < 1 || highest - lowest > 1 || island) continue;
          const cells = new Set();
          for (const [x, y, z] of ts) if (y == lowest) cells.add(K2(p.x + 4 * Math.floor((x - p.x + 2) / 4), p.z + 4 * Math.floor((z - p.z + 2) / 4)));
          for (const c of cells) {
            const b = o('Block', Math.floor(c / 8192) - 4096, lowest - 1, (c % 8192) - 4096, 0, 0, theme.ground);
            if (!fits([b], blockedUnder, null, anyGround)) continue;
            add([b]);
            noteGround(b, floor);
            fillUnder(b, floor);
          }
          continue;
        }
        // The twin may share the road's own tiles. Where one of the track's blocks is in them too it takes that block's
        // colour, so it never shows through as a recolour (an identical one is dropped at the end).
        const own = new Set(ts.map(([x, y, z]) => K(x, y, z)));
        for (const [b, ox, dy, oz, rr] of tw) {
          const piece = turnPart({ id: b, x: p.x + ox, y: p.y + dy, z: p.z + oz, rot: rr, axis: 0, color: theme.ground }, p.rot || 0, p.x, p.z);
          // (A corner's line of sight may brush the deck's edge. What ends under the deck hides nothing.)
          if (!fits([piece], blockedUnder, own, anyGround) && (stockLand || worldTiles(piece).some((t) => taken.has(K(...t))) || !tops(b, piece.rot).length || !mayLie(piece, own, 1.3, pi))) continue;
          for (const [x, y, z] of worldTiles(piece)) {
            const c = blockColour.get(K(x, y, z));
            if (c === undefined) continue;
            piece.color = c;
            break;
          }
          add([piece]);
          fillUnder(piece, floor);
          if (island) {
            const snap = (v, ph) => Math.round((v - ph) / 4) * 4 + ph;
            islandRoad.push({ cx: snap(piece.x, PX), cz: snap(piece.z, PZ), top: b == S.Block ? piece.y + 1 : piece.y });
            continue; // the island round it is built as one piece below
          }
          noteGround(piece, floor);
          // Widen: the same profile a cell beside the road (across a slope; all round on the flat).
          const sloped = b != S.Block;
          const dirs = sloped ? ((piece.rot || 0) % 2 == 0 ? [[4, 0], [-4, 0]] : [[0, 4], [0, -4]]) : [[4, 0], [-4, 0], [0, 4], [0, -4]];
          for (const [dx, dz] of dirs) {
            const q = { ...piece, x: piece.x + dx, z: piece.z + dz };
            if (latOf(q.x, q.z).fixedCells.has(K2(q.x, q.z)) || !fits([q], blockedGround) || worldTiles(q).some(([x, , z]) => land.bridged(K2(x, z)))) {
              // On the inside of a corner it may touch the line of sight, but not stand in it. Beside our own climbing road the
              // earth goes on before and after it: a gap there would be a step.
              if (stockLand || !sloped || !tops(q.id, q.rot).length || worldTiles(q).some((t) => taken.has(K(...t))) || !mayLie(q, null, 0.3, -1, isStock(p.id) ? 0.05 : 0.3)) continue;
              layShaped(q);
              noteGround(q, floor);
              fillShaped(q, floor);
              continue;
            }
            add([q]);
            noteGround(q, floor);
            fillUnder(q, floor);
          }
        }
      }
      // Anything still open under a road deck (a twin that did not fit, pieces side by side on the fine grid, a turn's
      // corner cells): a block under each open column, its top at the deck's lowest layer there, tried on the piece's own
      // grid first and then shifted until it fits, filled to the floor and sloped round like the rest.
      for (const p of parts) {
        if (!isRoad(p.id) || (p.axis || 0) != 0) continue;
        const low = new Map();
        for (const [x, y, z] of worldTiles(p)) low.set(K2(x, z), Math.min(low.get(K2(x, z)) ?? 1e9, y));
        for (const [c, y] of low) {
          if (y < 1 || y > ISLAND || land.bridged(c)) continue;
          const x = Math.floor(c / 8192) - 4096,
            z = (c % 8192) - 4096;
          if (taken.has(K(x, y - 1, z)) || T.occ.has(K(x, y - 1, z))) continue;
          if (T.roadCols.get(c)[0] < y) continue; // another road lower in this column: the space between stays open
          const px = Math.floor(p.x),
            pz = Math.floor(p.z),
            gx = px + 4 * Math.floor((x - px + 2) / 4),
            gz = pz + 4 * Math.floor((z - pz + 2) / 4);
          const tries = [[gx, gz]];
          for (let ox = x - 1; ox <= x + 2; ox++) for (let oz = z - 1; oz <= z + 2; oz++) if (ox != gx || oz != gz) tries.push([ox, oz]);
          for (const [ox, oz] of tries) {
            const b = o('Block', ox, y - 1, oz, 0, 0, theme.ground);
            if (!fits([b], blockedUnder, null, anyGround)) {
              continue;
            }
            add([b]);
            noteGround(b, 0);
            fillUnder(b, 0);
            break;
          }
        }
      }
      // The earth on the high side of the banks. A banked straight lies on a stock slope: that has a high side too.
      const bankFloor = (q) => (Math.min(...tops(q.id, q.rot).map(([x, z]) => roadLayerNear(q.x + x, q.z + z))) > ISLAND ? q.y - 3 : 0);
      const tiltedBanks = (is) =>
        is.flatMap((i) => {
          const p = parts[i];
          return (fitUnder(p.id) ?? A.twins[p.id])
            .filter((q) => q[0] == S0.BlockSlopedUp)
            .map(([b, ox, dy, oz, rr]) => ({ road: i, piece: turnPart({ id: b, x: p.x + ox, y: p.y + dy, z: p.z + oz, rot: rr, axis: 0, color: theme.ground }, p.rot || 0, p.x, p.z) }))
            .filter(({ piece }) => taken.has(K(piece.x, piece.y, piece.z)));
        });
      if (!stockLand) layBanks([...banks, ...tiltedBanks(banks.tilted ?? [])], bankFloor);
      // Road high in the air: one floating island round it, every coarse cell within two cells of the road, its top
      // level with the road's underside (taken from the nearest road cell), three layers thick, the convex corners
      // rounded with quarter-round blocks, and a ragged rock underside.
      if (islandRoad.length) {
        const nearC = new Map(); // cell -> {d, top}
        const W = 2;
        for (const c of islandRoad)
          for (let i = -W; i <= W; i++)
            for (let j = -W; j <= W; j++) {
              const k = K2(c.cx + 4 * i, c.cz + 4 * j);
              const d = Math.max(Math.abs(i), Math.abs(j));
              const e = nearC.get(k);
              if (!e || d < e.d || (d == e.d && c.top < e.top)) nearC.set(k, { d, top: c.top, cx: c.cx + 4 * i, cz: c.cz + 4 * j });
            }
        const isIn = (cx, cz) => nearC.has(K2(cx, cz));
        for (const { cx, cz, top } of nearC.values()) {
          if (top < 4 || taken.has(K(cx, top - 1, cz))) continue;
          const outN = !isIn(cx, cz - 4),
            outS = !isIn(cx, cz + 4),
            outW = !isIn(cx - 4, cz),
            outE = !isIn(cx + 4, cz);
          const corner = outN && outW ? 0 : outS && outW ? 1 : outS && outE ? 2 : outN && outE ? 3 : -1;
          for (let y = top - 7; y < top; y++) for (let x = cx - 2; x < cx + 2; x++) for (let z = cz - 2; z < cz + 2; z++) aloft.add(K(x, y, z));
          const head = corner >= 0 ? o('BlockOuterCorner', cx, top - 1, cz, corner, 0, theme.ground) : o('Block', cx, top - 1, cz, 0, 0, theme.ground);
          if (!fits([head], blockedGround)) continue;
          add([head]);
          fillUnder(head, top - 3);
          if (corner < 0) for (let x = cx - 2; x < cx + 2; x++) for (let z = cz - 2; z < cz + 2; z++) if (!T.roadCols.has(K2(x, z))) groundTop.set(K2(x, z), top);
          latOf(cx, cz).fixedCells.add(K2(cx, cz));
        }
      }

      // ---- the land round the route ----
      yield stage('Shaping the hills');
      shaping = true;
      land.terrain();
      shaping = false;
      if (!stockLand && A.fits) {
        // Where the road climbs on a mountain the land has come up to it by now, and carries these blocks.
        raisedPass = true;
        const low = banks.length,
          tilted = [];
        for (const [i, p] of parts.entries()) {
          const fit = fitUnder(p.id) ?? A.twins[p.id];
          if (!fit || (p.axis || 0) != 0 || !onSteps(p) || (p.rot || 0) % 1 || !isRoad(p.id)) continue;
          const ours = isOurs(fit);
          const ts = worldTiles(p),
            y = Math.min(...ts.map((t) => t[1])),
            cols = new Set(ts.map(([x, , z]) => K2(x, z)));
          if (y < 1 || ![...cols].some((c) => land.bridged(c))) continue; // laid above
          const carried = [...cols].filter((c) => taken.has(c * 8192 + y - 1 + 1024)).length;
          if (carried < cols.size * 0.8) continue; // a bridge has it
          if (ours) {
            layFit(i, p, fit, ts, 0, false);
            continue;
          }
          if (fit.some((q) => q[0] == S0.BlockSlopedUp)) tilted.push(i);
          for (const [b, ox, dy, oz, rr] of fit) {
            if (b == S0.Block) continue;
            const q = turnPart({ id: b, x: p.x + ox, y: p.y + dy, z: p.z + oz, rot: rr, axis: 0, color: theme.ground }, p.rot || 0, p.x, p.z);
            if (tops(b, q.rot).some(([x, z]) => taken.has(K(x + q.x, q.y, z + q.z)))) widen(q, 0);
          }
        }
        layBanks([...banks.slice(low), ...tiltedBanks(tilted)], () => 0);
        // What the land took away again from under an upper road (its hanging cubes) does not leave these hanging there.
        const block = new KeySet();
        for (const p of out) if (p.id == S0.Block && onSteps(p) && !(p.rot % 1)) someTile(p, (k) => void block.add(k));
        const shaped = [...banks, ...bankSide].map((q) => q.piece),
          loose = new Set();
        for (const q of shaped) {
          if (q.y < 1) continue;
          const list = tops(q.id, q.rot),
            held = list.filter(([x, z, , f]) => [1, 2, 3].some((d) => q.y + f - d < 0 || block.has(K(x + q.x, q.y + f - d, z + q.z)) || T.occ.has(K(x + q.x, q.y + f - d, z + q.z)))).length;
          if (held < list.length * 0.5) loose.add(q);
        }
        // Blocks of the land that lie wholly inside one of these are seen by nobody, or flicker where both end level.
        const inside = new KeyMap(); // column -> [foot, top] of the shape there
        for (const q of shaped) if (!loose.has(q)) for (const [x, z, h, f] of tops(q.id, q.rot)) inside.set(K2(x + q.x, z + q.z), [q.y + f, q.y + h]);
        for (const p of out) {
          if (p.id != S0.Block || !onSteps(p) || (p.rot || 0) % 1) continue;
          if (!someTile(p, (k) => {
            const s = inside.get(Math.floor(k / 8192)),
              y = (k % 8192) - 1024;
            return !(s && y >= s[0] && y + 1 <= s[1] + 0.07);
          })) loose.add(p);
        }
        if (loose.size) {
          const keep = out.filter((p) => !loose.has(p));
          keep.forEach((p, i) => (out[i] = p)), (out.length = keep.length);
        }
        // Level tops can be stood on; on a slope nothing stands that needs level ground.
        for (const q of shaped)
          if (!loose.has(q))
            for (const [x, z, h] of tops(q.id, q.rot)) {
              const c = K2(x + q.x, z + q.z),
                top = q.y + Math.round(h);
              if (T.roadCols.has(c) || (groundTop.get(c) ?? 0) > q.y + h) continue; // (a hill has grown over it)
              if (h > 1.95 && Math.abs(q.y + h - top) < 0.07) groundTop.set(c, top), slopeTop.delete(c);
              else if (h > 0.05) groundTop.delete(c), slopeTop.set(c, q.y + Math.floor(h));
            }
      }
      // ---- no holes: whatever the piece passes above left open ----
      // Works on tiles, whatever the part is (road on its side, the track's own blocks, pillars, our own ground):
      // a. air under any of it is filled to the floor (four layers of it under road higher than an island starts), except
      //    space a car drives in: over any part of the track (blocks get driven on as much as road), beside a road, in
      //    front of a driving face, in a jump's air, where the Test run went;
      // b. bare floor walled in by ground (a pocket, or a notch too narrow to read as open floor) becomes ground.
      yield stage('Closing gaps in the ground');
      {
        const BLOCK = A.stock.Block;
        const unK2 = (c) => [Math.floor(c / 8192) - 4096, (c % 8192) - 4096];
        // Where a car drives: round upright road as the corridor has it, for turned road only out from its driving face.
        const drive = new KeySet(),
          ceiling = new KeySet(); // columns whose lowest road hangs upside down: the car is under it
        for (const p of parts) {
          if (!isRoad(p.id)) continue;
          const a = p.axis || 0,
            o0 = sR(0, 0, 0, p.rot || 0, a),
            o1 = sR(0, 1, 0, p.rot || 0, a),
            n = o1.map((v, i) => v - o0[i]);
          for (const [x, y, z] of worldTiles(p)) {
            if (n[1] < 0 && T.roadCols.get(K2(x, z))[0] == y) ceiling.add(K2(x, z));
            for (let d = 0; d <= 3; d++)
              for (let i = -1; i <= 1; i++)
                for (let j = -1; j <= 1; j++) {
                  const u = n[0] ? 0 : i,
                    v = n[0] ? i : n[1] ? 0 : j,
                    w = n[2] ? 0 : j;
                  drive.add(K(x + n[0] * d + u, y + n[1] * d + v, z + n[2] * d + w));
                }
          }
        }
        const lowest = new KeyMap(); // column -> the lowest track tile in it, signs aside: above it can be driven
        for (const p of parts) {
          if (isStock(p.id) && A.cat[p.id] == 'Sign') continue;
          for (const [x, y, z] of worldTiles(p)) lowest.set(K2(x, z), Math.min(lowest.get(K2(x, z)) ?? Infinity, y));
        }
        const canFill = (x, y, z) => {
          const k = K(x, y, z),
            c = K2(x, z),
            road = T.roadCols.get(c);
          if (T.occ.has(k) || driven.has(k) || y > (lowest.get(c) ?? Infinity) || land.bridged(c) || inCity(k)) return false;
          if (road && y < road[0] && !ceiling.has(c)) return y == road[0] - 1 || !drive.has(k);
          return !road && !drive.has(k) && !tubeAir.has(k);
        };

        // Columns: the highest thing in each that wants ground under it, and the ground's own tiles.
        const top = new KeyMap(),
          solid = new KeySet(),
          have = new KeySet(),
          atFloor = new KeySet();
        const note = (ps, ours) => {
          for (const p of ps) {
            const sign = !ours && isStock(p.id) && A.cat[p.id] == 'Sign';
            someTile(p, (k) => {
              const c = Math.floor(k / 8192),
                y = (k % 8192) - 1024;
              if (ours) have.add(k);
              if (ours && p.id == BLOCK) solid.add(k);
              if (y == 0) atFloor.add(c);
              if (sign || y > ISLAND) return;
              const known = top.get(c);
              if (known !== undefined && known >= y && known >= 0) return; // no higher
              if (!(ours && T.roadCols.get(c)?.[0] > ISLAND) && !aloft.has(k)) top.set(c, Math.max(known ?? 0, y));
            });
          }
        };
        note(parts, false);
        note(out, true);
        for (const { piece: q } of [...banks, ...bankSide]) for (const [x, z, h, f] of tops(q.id, q.rot)) for (let y = q.y + f; y < Math.ceil(q.y + h - 0.05); y++) have.add(K(x + q.x, y, z + q.z));

        // Pieces that can fill: the block flat, and on each side (one tile thick). No triangles: their claimed tiles say
        // less than their faces, and cars hit them.
        const shape = (name, rot, axis) => ({ id: A.stock[name], rot, axis, ts: tiles(A.stock[name], rot, axis) });
        const boxes = [shape('Block', 0, 0), ...[2, 3, 4, 5].map((a) => shape('Block', 0, a))];
        const cover = function* (want, why, a, b) {
          const todo = new KeySet(want.map(([x, y, z]) => K(x, y, z))),
            wanted = new KeySet(todo);
          // A piece may lie only in what is to be filled, in our own blocks, or in our ground that has more above it.
          // A pocket too narrow for that may also take in the foot of our slope round it (ledge), never driving space.
          const okTile = (x, y, z, ledge) => {
            if (y < 0) return false;
            const k = K(x, y, z);
            if (wanted.has(k) || solid.has(k)) return true;
            if (!have.has(k) || drive.has(k) || driven.has(k)) return false;
            return y < (top.get(K2(x, z)) ?? 0) || (ledge && y == 0 && !tubeAir.has(k));
          };
          want.sort((a, b) => b[1] - a[1]);
          for (const [n, [x, y, z]] of want.entries()) {
            if (n % 64 == 0) yield tell(a + ((b - a) * n) / want.length);
            if (!todo.has(K(x, y, z))) continue;
            for (const ledge of why == 'pocket' ? [false, true] : [false]) {
              let best = null,
                bestN = 0;
              search: for (const s of boxes)
                for (const [a, b, c] of s.ts) {
                  const px = x - a,
                    py = y - b,
                    pz = z - c;
                  if (py < 0) continue;
                  let n = 0,
                    ok = true;
                  for (const [i, j, k] of s.ts) {
                    if (!okTile(px + i, py + j, pz + k, ledge)) {
                      ok = false;
                      break;
                    }
                    if (todo.has(K(px + i, py + j, pz + k))) n++;
                  }
                  if (!ok || n <= bestN) continue;
                  bestN = n;
                  best = { s, px, py, pz };
                  if (n == s.ts.length) break search;
                }
              if (!best) continue;
              const p = { id: best.s.id, x: best.px, y: best.py, z: best.pz, rot: best.s.rot, axis: best.s.axis, color: theme.ground };
              // Grass only where it is the top; a wall under a road is rock.
              if (why == 'under' && worldTiles(p).every(([tx, ty, tz]) => ty < (T.roadCols.get(K2(tx, tz))?.[0] ?? (top.get(K2(tx, tz)) ?? 0) + 1) - 1)) p.color = theme.rock;
              // (Under a road nobody sees the top of it either: on smooth land its wall is rock like the cliff beside it.)
              if (why == 'under' && p.axis && land.height?.(p.x, p.z) != null && worldTiles(p).every(([tx, , tz]) => T.roadCols.has(K2(tx, tz)))) p.color = theme.rock;
              add([p]);
              for (const [tx, ty, tz] of worldTiles(p)) {
                const k = K(tx, ty, tz);
                todo.delete(k);
                have.add(k);
                if (p.id == BLOCK) solid.add(k);
                if (ty == 0) atFloor.add(K2(tx, tz));
              }
              break;
            }
          }
        };

        // a. Under everything.
        const below = [];
        for (const c of new Set([...top.keys(), ...T.roadCols.keys()])) {
          const [x, z] = unK2(c),
            road = T.roadCols.get(c);
          const to = road ? road[0] : top.get(c),
            from = road && to > ISLAND ? to - 4 : 0;
          for (let y = from; y < to; y++) if (!have.has(K(x, y, z)) && canFill(x, y, z)) below.push([x, y, z]);
        }
        yield tell(0.1);
        yield* cover(below, 'under', 0.1, 0.7);
        yield tell(0.7);

        // b. Bare floor walled in by ground.
        if (atFloor.size) {
          let x0 = Infinity,
            x1 = -Infinity,
            z0 = Infinity,
            z1 = -Infinity;
          for (const c of atFloor) {
            const [x, z] = unK2(c);
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            z0 = Math.min(z0, z);
            z1 = Math.max(z1, z);
          }
          x0 -= 8;
          x1 += 8;
          z0 -= 8;
          z1 += 8;
          const W = x1 - x0 + 1,
            H = z1 - z0 + 1,
            N = W * H;
          const bare = new Uint8Array(N).fill(1),
            outside = new Uint8Array(N),
            wide = new Uint8Array(N),
            sum = new Int32Array((W + 1) * (H + 1));
          for (const c of atFloor) {
            const [x, z] = unK2(c);
            bare[(z - z0) * W + x - x0] = 0;
          }
          for (let j = 0; j < H; j++)
            for (let i = 0; i < W; i++) sum[(j + 1) * (W + 1) + i + 1] = bare[j * W + i] + sum[j * (W + 1) + i + 1] + sum[(j + 1) * (W + 1) + i] - sum[j * (W + 1) + i];
          const free = (i, j, n) => sum[(j + n) * (W + 1) + i + n] - sum[j * (W + 1) + i + n] - sum[(j + n) * (W + 1) + i] + sum[j * (W + 1) + i] == n * n;
          const around = (i) => [i % W ? i - 1 : -1, i % W < W - 1 ? i + 1 : -1, i - W, i + W].filter((q) => q >= 0 && q < N);
          // Open floor: where a square NOTCH wide fits, reached from outside.
          const NOTCH = 6,
            FIELD = 24; // walled-in floor with this much open room is a field, not a hole
          for (let j = 0; j + NOTCH <= H; j++)
            for (let i = 0; i + NOTCH <= W; i++) if (free(i, j, NOTCH)) for (let b = 0; b < NOTCH; b++) wide.fill(1, (j + b) * W + i, (j + b) * W + i + NOTCH);
          const reach = [0];
          outside[0] = 1;
          for (let h = 0; h < reach.length; h++)
            for (const n of around(reach[h]))
              if (!outside[n] && wide[n]) {
                outside[n] = 1;
                reach.push(n);
              }
          const seen = new Uint8Array(N),
            pocket = [];
          for (let s = 0; s < N; s++) {
            if (!bare[s] || outside[s] || seen[s]) continue;
            const cells = [s];
            seen[s] = 1;
            let field = false,
              rim = Infinity,
              road = Infinity; // the lowest road that is nearest to any of the pocket
            for (let h = 0; h < cells.length; h++) {
              const i = cells[h] % W,
                j = Math.floor(cells[h] / W);
              road = Math.min(road, roadLayerNear(x0 + i, z0 + j));
              if (!field && i + FIELD <= W && j + FIELD <= H && free(i, j, FIELD)) field = true;
              for (const n of around(cells[h])) {
                if (bare[n]) {
                  if (!outside[n] && !seen[n]) {
                    seen[n] = 1;
                    cells.push(n);
                  }
                } else {
                  const x = x0 + (n % W),
                    z = z0 + Math.floor(n / W);
                  let t = 0;
                  while (t < ISLAND && have.has(K(x, t, z))) t++;
                  rim = Math.min(rim, Math.max(1, t));
                }
              }
            }
            // A pocket that reaches road a layer or less off the floor is floor a car can drive off onto: it stays.
            if (field || rim == Infinity || road <= 1) continue;
            // Level with the lowest ground round it and a layer clear under the nearest road.
            for (const n of cells) {
              const x = x0 + (n % W),
                z = z0 + Math.floor(n / W),
                h = Math.min(rim, roadLayerNear(x, z) - 1);
              for (let y = 0; y < h; y++) {
                if (have.has(K(x, y, z)) || !canFill(x, y, z)) break;
                pocket.push([x, y, z]);
                top.set(K2(x, z), Math.max(top.get(K2(x, z)) ?? 0, y));
                if (y == h - 1 && !T.roadCols.has(K2(x, z))) groundTop.set(K2(x, z), h);
              }
            }
          }
          yield* cover(pocket, 'pocket', 0.8, 1);
        }
      }
      // ==== what stands on it ===========================================================================================
      land.cutBack?.();
      const groundTiles = new KeySet();
      for (const p of out) someTile(p, (k) => void groundTiles.add(k));
      const ground = (x, z, slopes) => groundTop.get(K2(x, z)) ?? (slopes ? slopeTop.get(K2(x, z)) : undefined) ?? (T.roadCols.has(K2(x, z)) || slopeTop.has(K2(x, z)) || roadLayerNear(x, z) > ISLAND ? undefined : 0);
      // Puts a scenery model with its middle at (x, z) on the ground there, turned at random. Trees, rocks and plants may
      // stand on a slope or a step, on its low side and sinking into the high side, but never deep or over an edge.
      // dense: a plant or stone that may reach into the plants round it, as in a real wood.
      const green = new KeySet(); // tiles of all plants and stones
      const plants = []; // each of them: [its number in whose, how far from the road]
      // (Of what was typed only what belongs there grows; own: it is that already.)
      function put(natural, model, x, z, why, colour, dense = false, own = false) {
        if (rules && !own) {
          const as = rules.swap(model, colour, x, z);
          if (!as) return false;
          [model, colour] = as;
        }
        // Our blocks turn by 45 degrees too. With them off, tm_autodeco_nature.js builds the same thing from stock blocks.
        const base = stock ? turnAll(root.TM.autodecoNature.make(model, colour, r), r.int(0, 3)) : one(model, colour).map((p) => ({ ...p, rot: r.int(0, 7) / 2 }));
        if (!base.length) return false;
        const ps = move(base, Math.round(x), 0, Math.round(z)),
          ts = partsTiles(ps),
          low = Math.min(...ts.map((t) => t[1])),
          foot = new Set();
        for (const [tx, ty, tz] of ts) if (ty == low) foot.add(K2(tx, tz));
        let gMin = Infinity,
          gMax = -Infinity;
        for (const c of foot) {
          const g = ground(Math.floor(c / 8192) - 4096, (c % 8192) - 4096, natural);
          if (g === undefined) return false;
          (gMin = Math.min(gMin, g)), (gMax = Math.max(gMax, g));
        }
        // A stock plant's straight sides would lie in one plane with a step's: those stand on level ground only.
        if (gMax - gMin > (stock ? 0 : natural && land.height?.(Math.round(x), Math.round(z)) >= 0 ? 2 : 1)) return false; // BLEND
        // On smooth ground a plant stands at the true height of the slope under its stem, at most a third of a layer over it.
        const stem = natural ? Math.floor((land.height?.(Math.round(x), Math.round(z)) ?? -1) + 0.3) : -1;
        const lifted = move(ps, 0, (natural ? Math.max(gMin, /^(Tree|Pine|Palm|Cactus)/.test(model) ? stem : Math.min(stem, gMin + 1)) : gMax) - low, 0); // BLEND
        if (!lifted.every((p) => inArea(p, opts.area))) return false; // whole or not at all: no half trees at an area's edge
        if (!fits(lifted, dense ? blockedObj : (q) => blockedObj(q) || gap.has(q), null, natural ? (q) => groundTiles.has(q) || (dense && green.has(q)) : null)) return false;
        add(lifted);
        plants.push([adds, dist[(Math.round(z) - gz0) * GW + Math.round(x) - gx0] ?? 99]);
        if (precision > 2 && natural) for (const p of lifted) someTile(p, (k) => void green.add(k));
        for (const [tx, ty, tz] of partsTiles(lifted)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) gap.add(K(tx + dx, ty, tz + dz));
        placed.push({ name: model, x: Math.round(x), z: Math.round(z), why });
        return true;
      }
      land.lighten?.();
      const earth = out.length, // the ground ends here
        earthAdds = adds;
      yield stage(`${land.story?.name ? land.story.name + ': p' : 'P'}lacing what stands on the land`);
      const story = land.scene(put);

      yield stage('Finishing the ground');
      if (theme.rock != theme.ground) root.TM.autodecoLand.settle(out.slice(0, earth), parts, theme.ground, theme.rock, progress);
      // The footing of a building that lies wholly in smooth ground has the ground's colour, or two colours lie in one plane.
      if (land.height?.(0, 0) != null) {
        const soil = new Set(),
          footing = (p) => p.id == S0.Block && !p.axis && p.rot % 1 == 0 && [p.x, p.y, p.z].every((v) => v % 1 == 0);
        for (const p of out.slice(0, earth)) if (p.color == theme.ground && footing(p)) for (const t of worldTiles(p)) soil.add(K(...t));
        for (const p of out.slice(earth)) if (p.color == theme.rock && footing(p) && worldTiles(p).filter((t) => soil.has(K(...t))).length > 8) p.color = theme.ground;
      }
      if (rules) {
        rules.colour(out, earth, theme.ground, theme.rock, (p) => whose.get(p));
        const stay = rules.last(out);
        if (stay.length < out.length) stay.forEach((p, i) => (out[i] = p)), (out.length = stay.length);
        root.TM.autodecoLand.settle(out, parts, theme.ground, theme.rock); // the colours once more, now with all that stands on the ground
        rules.darken(out, theme.rock);
      }
      // Nothing sticks out beside the deck where a car can meet it: whether a part rises more than half a layer over a deck it
      // touches, from that deck's own layer to three over it, near the drive. (Three layers of track are a wall, seen from its
      // back, and what is behind the track's own tiles is out of reach too.)
      const deckTops = new Map(),
        near8 = new KeyMap(); // by squares of eight tiles: the heights the drive has there
      parts.forEach((p, i) => {
        for (const [c, h] of deckOf(i)) deckTops.has(c) ? deckTops.get(c).push(h) : deckTops.set(c, [h]);
      });
      for (const p of S) {
        const c = K2(Math.floor(p.x / 8), Math.floor(p.z / 8));
        near8.has(c) ? near8.get(c).push(p) : near8.set(c, [p]);
      }
      const isWall = (x, y, z) => {
        let n = 1;
        for (let d = 1; d < 4 && T.occ.has(K(x, y + d, z)); d++) n++;
        for (let d = 1; d < 4 && T.occ.has(K(x, y - d, z)); d++) n++;
        return n > 2;
      };
      const meets = (p) => {
        const cx = Math.floor(p.x / 8),
          cz = Math.floor(p.z / 8);
        let by = false;
        for (let a = -1; a < 2 && !by; a++) for (let b = -1; b < 2 && !by; b++) by = !!near8.get(K2(cx + a, cz + b))?.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 8 && Math.abs(q.y - p.y) < 4);
        if (!by) return false;
        return worldTiles(p).some(([x, y, z]) => {
          const k = K(x, y, z);
          if (!corridor.has(k) || T.occ.has(k)) return false;
          const own = p.axis || (p.rot || 0) % 1 || p.x % 1 || p.z % 1 ? null : tops(p.id, p.rot).find((t) => t[0] == x - p.x && t[1] == z - p.z),
            high = Math.min(y + 1, own ? p.y + own[2] : y + 1);
          for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) for (const h of deckTops.get(K2(x + a, z + b)) ?? []) {
            const deck = Math.floor(h);
            if (high - h <= 0.6 || y < deck || y > deck + 3 || isWall(x + a, deck, z + b)) continue;
            if ((a || b) && y > h && T.occ.has(K(x + a, y, z + b))) continue;
            return true;
          }
          return false;
        });
      };
      // Exact duplicates add nothing; drop them, and whatever the track has itself: what is returned here is what
      // Remove deletes later, so it must never name one of the track's own parts.
      yield tell(0.7);
      const seenP = new Set(parts.map((p) => [p.id, p.x, p.y, p.z, p.rot || 0, p.axis || 0].join()));
      const add2 = [];
      for (const p of out) {
        const k = [p.id, p.x, p.y, p.z, p.rot || 0, p.axis || 0].join();
        if (seenP.has(k)) continue;
        seenP.add(k);
        if (inArea(p, opts.area)) add2.push(p);
      }
      if (wish?.paints && rules && Object.keys(wish.paints).length) {
        // "Red trees, blue rocks and purple grass": all of them, those in the greater things too.
        const { keysOf, kindOf } = root.TM.autodecoRules,
          C1 = wish.paints;
        for (const p of add2) {
          const own = kindOf(p.id) ?? [],
            as = whose.get(p) > earthAdds && called.has(whose.get(p)) ? keysOf(called.get(whose.get(p))) : [];
          if (own.length) {
            if (C1.trees && own.includes('trees') && !own.includes('deadtrees')) p.color = C1.trees;
            else if (C1.rocks && own[0] == 'rocks') p.color = C1.rocks;
            else if (C1.bushes && own.includes('bushes')) p.color = C1.bushes;
            else if (C1.grass && own.includes('grass')) p.color = C1.grass;
          } else if (p.color == 36) p.color = as.includes('trees') && !as.includes('rocks') ? C1.trees ?? 36 : C1.grass ?? 36;
          else if (p.color == 1 && C1.rocks && as.includes('rocks') && !as.includes('built')) p.color = C1.rocks;
        }
      }
      if (wish?.amounts?.length && rules) {
        // "Fewer trees near the end": what is more than its share there goes, each thing whole.
        const { keysOf, kindOf } = root.TM.autodecoRules,
          alongAt = (x, z) => {
            let d = Infinity,
              i = 0;
            S.forEach((p, j) => {
              const e = (p.x - x) ** 2 + (p.z - z) ** 2;
              if (e < d) (d = e), (i = j);
            });
            return i / Math.max(1, S.length - 1);
          },
          keep = (keys, x, z) => {
            const at = alongAt(x, z),
              v = Math.min(...keys.map((k) => root.TM.autodecoPrompt.share(wish, k, at)));
            return v >= 1 || (v > 0 && (((x * 73.13 + z * 37.71 + (opts.seed ?? 1) * 11.7) % 1) + (((x * 12.9898 + z * 78.233) % 6.2832) + 6.2832)) % 1 < v);
          },
          some = new Set(wish.amounts.flatMap((a) => a.keys)),
          gone = new Map(), // call of add -> whether that thing goes
          kindsOf = (p) => (whose.get(p) > earthAdds && called.has(whose.get(p)) ? keysOf(called.get(whose.get(p))) : []);
        for (let i = add2.length; i--; ) {
          const p = add2[i],
            w = whose.get(p),
            own = (kindOf(p.id) ?? []).filter((k) => some.has(k)),
            as = kindsOf(p).filter((k) => some.has(k));
          if (as.length && !gone.has(w)) gone.set(w, !keep(as, p.x, p.z));
          if (gone.get(w) || (own.length && !keep(own, p.x, p.z))) add2.splice(i, 1);
        }
        for (let i = placed.length; i--; ) {
          const e = placed[i],
            as = keysOf(e.name).filter((k) => some.has(k));
          if (as.length && e.x != null && !keep(as, e.x, e.z)) placed.splice(i, 1);
        }
      }
      let shown = hollow(add2.filter((p) => !meets(p)));
      // Still more than a map may have (the land has been made to fit as far as that can be told before): the plants and stones
      // furthest from the road go, each whole, until it fits; after them the small things and then the great ones that stand
      // well away from it; what stood on them goes too (standing).
      const over = shown.length + (quarter?.parts.length ?? 0) - root.TM.autodecoLand.MOST_PARTS;
      if (over > 0) {
        const size = new Map(),
          gone = new Set();
        for (const p of shown) size.set(whose.get(p), (size.get(whose.get(p)) ?? 0) + 1);
        let n = 0;
        const drop = (list) => {
          for (const [k] of list.sort((a, b) => b[1] - a[1] || b[0] - a[0])) {
            if (n >= over) break;
            (n += size.get(k) ?? 0), gone.add(k);
          }
        };
        drop(plants);
        if (n < over) {
          const far = new Map();
          for (const p of shown) {
            const k = whose.get(p);
            if (k > earthAdds && !gone.has(k)) far.set(k, Math.min(far.get(k) ?? 99, dist[(Math.floor(p.z) - gz0) * GW + Math.floor(p.x) - gx0] ?? 99));
          }
          const away = [...far].filter(([, d]) => d >= 10);
          drop(away.filter(([k]) => size.get(k) < 200));
          drop(away.filter(([k]) => size.get(k) >= 200));
        }
        shown = shown.filter((p) => !gone.has(whose.get(p)));
      }
      if (!opts.area && shown.length) {
        // What the driver would look into from the air is closed; the lids are land, and a plant in their way goes whole.
        const grown = new Set(plants.map(([k]) => k)),
          lids = root.TM.autodecoLand.closeHoles({ parts: shown, own: parts, S, worldTiles, blocked: (x, y, z) => blockedGround(K(x, y, z)), plant: (p) => grown.has(whose.get(p)), thing: (p) => whose.get(p) > earthAdds, name: (p) => whose.get(p), ground: theme.ground, rock: theme.rock });
        shown = shown.filter((p) => !lids.drop.has(whose.get(p)));
        for (const p of lids.add.slice(0, Math.max(0, root.TM.autodecoLand.MOST_PARTS - shown.length - (quarter?.parts.length ?? 0)))) whose.set(p, 0), shown.push(p);
      }
      if (!opts.area) shown = standing(shown, T, rules?.air.size ? new Set([...(land.air ?? []), ...rules.air]) : land.air);
      if (theme.rock != theme.ground) shown = root.TM.autodecoLand.mend(shown, (i) => whose.get(shown[i]) > earthAdds, S, theme.ground, theme.rock);
      const there = new Set(shown),
        groups = [];
      for (const g of land.groups?.() ?? []) {
        const ps = g.parts.filter((p) => there.has(p));
        if (ps.length) groups.push({ ...g, parts: ps, box: boxOf(ps) });
      }
      const banner = opts.banner && !stock;
      let paint = opts.road ? roadPaint(T, L, placed, story, rules ? rules.road(theme.ground) : theme.ground, (opts.env ?? 0) + 1) : banner ? [] : null;
      if (banner) paint = bannerPaint(T, S, THEMES[opts.theme] ? opts.theme : 'meadow', paint);
      paint = paint?.filter((p) => inArea(p, opts.area));
      const landParts = shown;
      if (quarter) {
        // The city was kept by itself until now, so that no step of the land changes it.
        for (let i = placed.length; i--; ) if (quarter.has(placed[i].x, placed[i].z)) placed.splice(i, 1);
        quarter.seal(shown);
        const mine = quarter.parts.filter((p, i) => {
          const k = [p.id, p.x, p.y, p.z, p.rot || 0, p.axis || 0].join();
          whose.set(p, adds + quarter.things[i]);
          return !seenP.has(k) && seenP.add(k) && inArea(p, opts.area);
        });
        shown = shown.concat(hollow(mine));
      }
      opts.progress?.(1, said);
      // things: for each part 0 (the land), or the number of the thing it belongs to (a house, a tree), which stands whole
      // or not at all.
      const stats = { parts: shown.length, ...(land.air?.size && { sky: true }), line: runLine ? 'run' : 'road', story: story.name, ...(wish ? { ...root.TM.autodecoPrompt.tell(wish), noRoom: root.TM.autodecoPrompt.noRoom(wish, placed), ...(rules ? ((told) => ({ ...told, story: rules.title(story.name, told) }))(rules.report({ parts: landParts, placed, of: (p) => (whose.get(p) > earthAdds ? called.get(whose.get(p)) : undefined), road: T.occ,  ...land.measure() })) : null) } : null), turns: L.turns.length, straights: L.straights.length, ours: T.ours };
      if (wish?.amounts?.length && rules) root.TM.autodecoPrompt.withAmounts(stats, wish);
      if (quarter) root.TM.autodecoPrompt.withCity(stats, wish, quarter.built);
      return { add: shown, things: shown.map((p) => Math.max(0, whose.get(p) - earthAdds)), placed: quarter ? [...placed, ...quarter.placed] : placed, groups, ...(paint && { paint }), stats };
    }

    return { C, THEMES, rng, tiles, worldTiles, partsTiles, turnPart, turnAll, move, K, K2, isRoad, isStart, isCheck, isFinish, hasCollision, o, okColour, sR, readTrack, analyseLine, lineFromTrack, lineOverTiles, decorate, steps, inArea, overRoad };
  }

  const engine = makeEngine(root.TM_AUTODECO, root.TM_DATA);
  root.TM.autodeco = { engine };
  if (typeof document == 'undefined') return;

  // ==== the editor's Auto deco tab ==================================================================================
  // A tab beside Assets in the editor's top bar opens a small panel: theme, scene (creatures, a
  // town, old stones or a surprise), how much, the whole map or an area, then Decorate (the underbody is always built). An area is picked
  // like a copy: the copy tool's two corners (tools/patch.js: __beAreaPicking, __beAreaPicked, __beAreaBox draws it).
  // With an area, Decorate and Remove only touch the last decoration inside it. With no finished Test run of this route Decorate asks first: Test run, or Decorate anyway.
  // The decoration is one undo step; decorating again replaces the last one, and Remove takes it away.
  // With "Match road color" the road's paint comes and goes with the decoration: in the same step, kept with its version, and
  // the road's own colours are back before anything else happens to it. "Match checkpoint color" does the same for the
  // checkpoints' banners, which are yellow otherwise.
  // It is made in a worker (tm_autodeco_worker.js) behind a loading bar, and the track only changes when it is done. The
  // versions made for this track are kept, over a reload too: Back and Forward put one in place of another.
  // Hooks (tools/patch.js): __beCupEditor (scene, history, commit), and TM.tools.bestLine for the driven line.
  const WORKER = document.currentScript.src.replace('tm_autodeco.js', 'tm_autodeco_worker.js'); // with this file's own ?stamp
  const KEY = 'be-autodeco';
  const LAST_KEY = 'be-autodeco-last';
  const store = {
    get: (k) => {
      try {
        return JSON.parse(localStorage.getItem(k));
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v));
      } catch {}
    },
  };
  const AMOUNTS = { light: ['Light', 0.55], normal: ['Normal', 1], lots: ['Lots', 1.5] };
  const PRECISION = { low: ['Low', 0], medium: ['Medium', 1], high: ['High', 2], ultra: ['Ultra high', 3] }; // how finely it is worked out
  const BLOCKS = { all: 'On', stock: 'Off' };
  const ROAD = { on: 'On', off: 'Off' }; // for the checkpoints' banners too
  const TERRAIN = { smooth: 'Smooth', blocky: 'Blocky' };
  const SCENES = root.TM.autodecoLand.KINDS;
  let prefs = Object.assign({ scene: 'any', blocks: 'all', land: 'all', terrain: 'smooth', prompt: '', amount: 'normal', precision: 'high', road: 'on', banner: 'off', seed: 1 }, store.get(KEY) ?? {});
  if (!SCENES[prefs.scene]) prefs.scene = 'any';
  delete prefs.theme;
  if (!PRECISION[prefs.precision]) prefs.precision = 'high';
  if (!BLOCKS[prefs.blocks]) prefs.blocks = 'all';
  if (!BLOCKS[prefs.land]) prefs.land = 'all';
  if (!TERRAIN[prefs.terrain]) prefs.terrain = 'smooth';
  if (!ROAD[prefs.road]) prefs.road = 'on';
  if (!ROAD[prefs.banner]) prefs.banner = 'off';
  delete prefs.style;
  // Where to decorate: the whole map, or the picked box of tiles {x0, y0, z0, x1, y1, z1}. Forgotten with the editor.
  let where = 'all',
    area = null,
    pickTimer = null,
    undoTimer = null,
    hint = null;
  const theArea = () => (where == 'area' ? area : null);
  let ui = null,
    css = null;
  const editor = () => self.__beCupEditor ?? null;
  // The theme follows the map's own environment until the player picks one for this map. Another map follows its own again.
  let picked = null;
  const themeNow = () => picked ?? ['meadow', 'winter', 'desert'][editor()?.scene()?.getTrackData()?.environment] ?? 'meadow';
  const pkey = (p) => [p.id, p.x, p.y, p.z, p.rot || 0, p.axis || 0].join(',');

  function trackParts() {
    const out = [];
    editor()
      ?.scene()
      ?.getTrackData()
      ?.forEachPart((x, y, z, id, rot, axis, color, cp, so) => out.push({ id, x, y, z, rot, axis, color, cp, so }));
    return out;
  }
  // Decorations are remembered by part, place, turn and colour, so a piece painted or replaced by hand is the
  // track's own from then on. The last two are kept: undo after decorating again brings the one before back.
  // Each is {deco, paint, hands}. deco: its parts. paint: the track's own road that it gave another colour, the colour it
  // had as was. hands: the road (pkey) that the player painted, replaced or took away since: what is there is his now, and
  // never painted again.
  const dkey = (p) => pkey(p) + ',' + (p.color | 0);
  let decos = null; // also in memory, for when the browser has no room to store them
  const FIELDS = ['id', 'x', 'y', 'z', 'rot', 'axis', 'color'];
  const PAINT = [...FIELDS, 'was'];
  const rows = (ps, fields) => ps.map((p) => fields.map((f) => p[f]));
  const unrow = (list, fields) => list.map((r) => Object.fromEntries(fields.map((f, i) => [f, r[i]])));
  function lastDecos() {
    if (!decos) {
      const v = store.get(LAST_KEY);
      // (Before there was paint, each was only the list of its parts.)
      decos = Array.isArray(v?.decos) ? v.decos.map((d) => (Array.isArray(d) ? { deco: d, paint: [], hands: [] } : d)) : [];
    }
    return decos;
  }
  function keepDecos(list) {
    decos = list.filter((d) => d.deco.length || d.paint.length).map((d) => ({ deco: rows(d.deco, FIELDS), paint: rows(d.paint, PAINT), hands: d.hands }));
    store.set(LAST_KEY, null); // free its room first
    store.set(LAST_KEY, decos.length ? { decos } : null);
    if (decos.length > 1 && !store.get(LAST_KEY)) store.set(LAST_KEY, { decos: decos.slice(0, 1) });
  }
  // The colour a part had before it got this paint: ask once for each part. Two pieces of road can lie in one place, told
  // apart by nothing but the colour they had, so each entry counts for one part.
  function unpaint(paint) {
    const was = new Map();
    for (const p of paint) was.has(dkey(p)) ? was.get(dkey(p)).push(p.was) : was.set(dkey(p), [p.was]);
    return (p) => was.get(dkey(p))?.shift() ?? p.color;
  }
  // What of a decoration is in the track now, as {deco, paint, hands}: all empty when none is.
  function lastDeco(parts) {
    const have = new Set(parts.map(dkey)),
      still = (list) => list.filter((p) => have.has(dkey(p))),
      half = (list) => list.length > 0 && still(list).length >= list.length / 2;
    let best = stateNow();
    if (best) best = { ...best, deco: unpack(best.data) };
    else {
      // Known by half of its parts or half of its paint: the road stays painted when the player deletes the rest by hand. Of
      // two the one with more in the track, and of equals the later one, which is first in the list.
      let most = 0;
      for (const d of lastDecos()) {
        const it = { deco: unrow(d.deco, FIELDS), paint: unrow(d.paint, PAINT), hands: d.hands },
          count = still(it.deco).length + still(it.paint).length;
        if ((half(it.deco) || half(it.paint)) && count > most) (best = it), (most = count);
      }
    }
    if (!best) return { deco: [], paint: [], hands: [] };
    return { deco: still(best.deco), paint: still(best.paint), hands: [...new Set([...best.hands, ...best.paint.filter((p) => !have.has(dkey(p))).map(pkey)])] };
  }
  const isThere = (d) => d.deco.length + d.paint.length > 0;

  // ---- versions ----
  // What was made for this track, oldest first: {data, paint, name, look, seed, own, groups, keep}. data: every
  // part of the decoration, without those the player took away by hand; own: where the track's own parts were when it was
  // made (pkey).
  const MOST = 15;
  let versions = [];
  // Which decoration each of our undo steps left in the track: its list of added parts -> {data, version, paint, hands}. The last of
  // them in the undo list is what is there now, whatever was undone or redone since.
  const states = new WeakMap();
  function stateNow() {
    const undo = editor()?.history?.()[0] ?? [];
    for (let i = undo.length - 1; i >= 0; i--) if (states.has(undo[i].added)) return states.get(undo[i].added);
    return null;
  }
  const KEPT = [...FIELDS, 'thing']; // thing: the number of the house or tree it belongs to, 0 for the land
  const pack = (ps) => Float64Array.from(ps.flatMap((p) => KEPT.map((f) => p[f] ?? 0)));
  const unpack = (d) => Array.from({ length: d.length / KEPT.length }, (_, i) => Object.fromEntries(KEPT.map((f, j) => [f, d[i * KEPT.length + j]])));
  // The one in the track now: null after Remove, or when undone to before the first.
  let found = null; // the version that was in the track before our first undo step
  function versionNow(there) {
    const now = stateNow();
    return now ? now.version : isThere(there) && versions.includes(found) ? found : null;
  }

  // They outlast a reload in the browser's own database: the newest of the last tracks, each found again by its road.
  const TRACKS = 6, // so many tracks
    ROOM = 6e6; // so many bytes of parts for each
  let shelf = null, // the number under which this track's versions are kept
    saving = null;
  function database(does) {
    return new Promise((res, rej) => {
      const ask = indexedDB.open('be-autodeco', 1);
      ask.onupgradeneeded = () => (ask.result.createObjectStore('tracks', { keyPath: 'id' }), ask.result.createObjectStore('versions'));
      ask.onblocked = ask.onerror = () => rej(ask.error ?? new Error('blocked'));
      ask.onsuccess = () => {
        const db = ask.result,
          t = db.transaction(['tracks', 'versions'], 'readwrite');
        let got;
        t.oncomplete = () => (db.close(), res(got));
        t.onabort = () => (db.close(), rej(t.error));
        does(t.objectStore('tracks'), t.objectStore('versions'), (v) => (got = v));
      };
    });
  }
  const roads = () => trackParts().filter((p) => engine.isRoad(p.id)).map(pkey);
  function saveVersions() {
    clearTimeout(saving);
    if (!versions.length || !self.indexedDB) return;
    const list = versions,
      id = (shelf ??= Date.now()),
      own = roads();
    saving = setTimeout(() => {
      const newest = list.filter((_, i) => i == list.length - 1 || list.slice(i).reduce((n, v) => n + v.data.byteLength, 0) <= ROOM);
      database((tracks, stored) => {
        tracks.put({ id, at: Date.now(), roads: own });
        stored.put(newest, id);
        tracks.getAll().onsuccess = (e) => {
          for (const old of e.target.result.sort((a, b) => b.at - a.at).slice(TRACKS)) tracks.delete(old.id), stored.delete(old.id);
        };
      }).catch((e) => console.warn('Auto deco: the versions are not kept over a reload:', e));
    }, 600);
  }
  // Those of the track in the editor, where most of its road is that of a track known here.
  function recallVersions() {
    const now = roads(),
      list = versions;
    if (list.length || !now.length || !self.indexedDB) return;
    const own = new Set(now);
    let id = null;
    database((tracks, stored, give) => {
      tracks.getAll().onsuccess = (e) => {
        let best = 0.8;
        for (const t of e.target.result.sort((a, b) => b.at - a.at)) {
          const same = t.roads.filter((k) => own.has(k)).length / Math.max(t.roads.length, now.length);
          if (same > best) (best = same), (id = t.id);
        }
        if (id != null) stored.get(id).onsuccess = (e) => give(e.target.result);
      };
    })
      .then((kept) => {
        if (!kept?.length || !ui || versions !== list || list.length || job) return;
        (versions = kept), (shelf = id);
        // Which of them is in the track.
        const have = new Set(lastDeco(trackParts()).deco.map(dkey));
        let most = have.size / 2;
        for (const v of kept) {
          const n = unpack(v.data).filter((p) => have.has(dkey(p))).length;
          if (n > most) (most = n), (found = v);
        }
        refresh();
      })
      .catch((e) => console.warn('Auto deco: no versions from before:', e));
  }
  function forgetVersions() {
    (versions = []), (found = shelf = null);
  }
  // Where that is among them: before the first when it is so old that it has been dropped, after the last when none is there.
  const placeOf = (v) => (v ? versions.indexOf(v) : versions.length);

  // What of a decoration (want) finds no room any more, because of what was built since. Nothing of it may be in those
  // parts, nor in the space a car needs over new road. A house or tree is left out whole, and so is what would be left
  // hanging in the air.
  const BESIDE = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  function noRoom(want, own, built) {
    const { K, worldTiles } = engine,
      full = new Set();
    for (const p of built)
      for (const t of worldTiles(p)) {
        full.add(K(...t));
        if (engine.isRoad(p.id)) engine.overRoad(...t, full);
      }
    const at = want.map(worldTiles),
      things = new Set(),
      out = new Set();
    want.forEach((p, i) => at[i].some((t) => full.has(K(...t))) && (p.thing ? things.add(p.thing) : out.add(p)));
    for (const p of want) if (things.has(p.thing)) out.add(p);
    if (!out.size) return out;
    // Parts that touch hang together: up[i] leads to the first of the ones i hangs together with.
    const up = want.map((_, i) => i),
      first = (i) => {
        while (up[i] != i) i = up[i] = up[up[i]];
        return i;
      },
      tile = new Map(),
      thing = new Map(),
      track = new Set(),
      opened = new Set(); // tiles of what is left out
    for (const p of own) for (const t of worldTiles(p)) track.add(K(...t));
    want.forEach((p, i) => {
      if (out.has(p)) return at[i].forEach((t) => opened.add(K(...t)));
      if (p.thing) thing.has(p.thing) ? (up[i] = first(thing.get(p.thing))) : thing.set(p.thing, i);
      for (const t of at[i]) {
        const k = K(...t);
        tile.has(k) ? (up[first(i)] = first(tile.get(k))) : tile.set(k, i);
      }
    });
    const stands = new Set(),
      cut = new Set();
    want.forEach((p, i) => {
      if (out.has(p)) return;
      for (const [x, y, z] of at[i]) {
        if (y <= 0) stands.add(i);
        for (const [a, b, c] of BESIDE) {
          if (y + b < 0) continue;
          const k = K(x + a, y + b, z + c);
          if (tile.has(k)) up[first(i)] = first(tile.get(k));
          else if (track.has(k)) stands.add(i);
          else if (opened.has(k)) cut.add(i);
        }
      }
    });
    const held = new Set([...stands].map(first)),
      loose = new Set([...cut].map(first).filter((i) => !held.has(i)));
    want.forEach((p, i) => !out.has(p) && loose.has(first(i)) && out.add(p));
    return out;
  }

  // The scene looks for each part to delete from the start of its list and takes the first in that place. So what is to go
  // moves to the front, in its order: quick on a big track, and never the track's own part instead. Gives those it found, as
  // [what was asked for, the scene's part].
  function toFront(scene, parts) {
    const list = scene.__bePlaced(),
      order = new Map(),
      [front, rest] = [[], []];
    parts.forEach((p, i) => (order.has(dkey(p)) ? order.get(dkey(p)).push(i) : order.set(dkey(p), [i])));
    for (const t of list) {
      const i = order.get(dkey({ id: t.trackPartData.configuration.id, x: t.x, y: t.y, z: t.z, rot: t.rotation, axis: t.rotationAxis, color: t.color }))?.shift();
      i == null ? rest.push(t) : front.push([i, t]);
    }
    front.sort((a, b) => a[0] - b[0]);
    if (front.length) [...front.map((e) => e[1]), ...rest].forEach((t, i) => (list[i] = t));
    return front.map(([i, t]) => [parts[i], t]);
  }
  // Undo and redo go through a step's lists of parts and delete them one by one, half a minute for a big decoration on a big
  // track. These lists bring their parts to the front as soon as someone starts to go through them.
  function quick(scene, parts) {
    parts[Symbol.iterator] = function () {
      toFront(scene, this.map((p) => ({ ...p, rot: p.rotation, axis: p.rotationAxis })));
      return this.values();
    };
    return parts;
  }

  // Puts one decoration (want: {deco, paint}) in the place of another (had: from lastDeco) as one undo step. Parts in both
  // stay as they are, and a part of the track's own is never touched, but for the road's paint: where it has the same piece
  // already, painted or not, that one stays.
  // since: keys of the track's own parts when want was made. What was built after that keeps its room.
  // What the player took out of the old one by hand is taken out of its version too, so it does not come back with it.
  function swap(scene, all, had, { deco: want, paint }, version, since) {
    const old = had.deco,
      oldKeys = new Set(old.map(dkey)),
      own = all.filter((p) => !oldKeys.has(dkey(p))),
      ownAt = new Set(own.map(pkey)),
      wantAt = new Set(want.map(pkey)),
      built = own.filter((p) => !since.has(pkey(p)) && !wantAt.has(pkey(p)));
    const no = built.length ? noRoom(want, own, built) : new Set(),
      stays = want.filter((p) => !ownAt.has(pkey(p)) && !no.has(p));
    const from = versionNow(had);
    if (from) {
      // What is there now, what the player painted, and what had found no room.
      const placed = new Set(unpack(stateNow()?.data ?? from.data).map(dkey));
      from.data = pack([...old, ...unpack(from.data).filter((p) => !oldKeys.has(dkey(p)) && (ownAt.has(pkey(p)) || !placed.has(dkey(p))))]);
    }
    // The road: from the colour it has now to its own or the new paint. Only the colour changes, and only where the road is
    // as it was when that paint was chosen.
    const { K } = engine,
      spots = (p) => [...engine.worldTiles(p), [p.x, p.y, p.z]], // its tiles, and where it is put (some walls leave that free)
      before = unpaint(had.paint),
      next = new Map(paint.map((p) => [pkey(p) + ',' + p.was, p.color])),
      byHand = new Set(), // the spots of the player's road
      painted = [],
      recolour = []; // with the new colour as to
    for (const k of had.hands) {
      const [id, x, y, z, rot, axis] = k.split(',').map(Number);
      for (const t of spots({ id, x, y, z, rot, axis })) byHand.add(K(...t));
    }
    for (const p of own) {
      const was = before(p);
      let color = next.get(pkey(p) + ',' + was) ?? was;
      if (color != was && was == p.color && byHand.size && spots(p).some((t) => byHand.has(K(...t)))) color = was;
      if (color != was) painted.push({ ...p, color, was });
      if (color != p.color) recolour.push({ ...p, to: color });
    }
    const left = new Set(stays.map(dkey)),
      removed = [],
      added = [];
    let taken = 0;
    for (const [{ to }, t] of toFront(scene, [...old.filter((p) => !left.has(dkey(p))), ...recolour]))
      try {
        const id = t.trackPartData.configuration.id,
          road = to != null;
        // The new one goes in before the old one goes (the first in its place), so the road is never lost.
        if (road) scene.setPart(t.x, t.y, t.z, id, t.rotation, t.rotationAxis, to, t.checkpointOrder, t.startOrder);
        const q = scene.deleteSpecificPart(id, t.x, t.y, t.z, t.rotation, t.rotationAxis);
        if (!q) continue;
        removed.push(q);
        if (road) added.push({ ...q, color: to });
        else taken++;
      } catch (e) {
        console.warn('Auto deco part', t, e);
      }
    const now = [];
    for (const p of stays) {
      if (oldKeys.has(dkey(p))) {
        now.push(p);
        continue;
      }
      try {
        scene.setPart(p.x, p.y, p.z, p.id, p.rot, p.axis, p.color, null, null);
        added.push({ id: p.id, x: p.x, y: p.y, z: p.z, rotation: p.rot, rotationAxis: p.axis, color: p.color, checkpointOrder: null, startOrder: null });
        now.push(p);
      } catch (e) {
        console.warn('Auto deco part', p, e);
      }
    }
    const after = { deco: now, paint: painted, hands: had.hands };
    states.set(added, { data: pack(now), version, paint: painted, hands: after.hands });
    editor().commit(quick(scene, removed), quick(scene, added));
    keepDecos([after, had]);
    const banners = painted.filter((p) => self.TM.cpBanner(p.color) != self.TM.cpBanner(p.was)); // the others got new ground only
    return { removed: taken, now: now.length, leftOut: no.size, road: recolour.length, painted: painted.length - banners.length, banner: banners[0]?.color };
  }

  const leftOut = (d) => (d.leftOut ? ` ${d.leftOut} left out where you have built since.` : '');
  function step(by) {
    const scene = editor()?.scene();
    if (!scene || job || placing) return;
    placing = true;
    status('Placing…');
    sync();
    // A moment for the page to show that: a big map takes a second or two to place.
    setTimeout(() => {
      placing = false;
      try {
        if (!ui || editor()?.scene() !== scene) return;
        const all = trackParts(),
          had = lastDeco(all),
          v = versions[placeOf(versionNow(had)) + by];
        if (!v || away()) return status('');
        const d = swap(scene, all, had, { deco: unpack(v.data), paint: v.paint }, v, v.own);
        status(`${v.name}: ${d.now} parts.${leftOut(d)} Undo goes back.`);
        saveVersions();
      } catch (e) {
        console.error('Auto deco:', e);
        status('Auto deco failed: ' + e.message);
      } finally {
        refresh();
      }
    }, 40);
  }

  // ---- keeping a piece ----
  // With an engine that can (autodecoLand.KEEPS), the panel lists the map's main things (decorate's groups). Those switched
  // to Keep go into the next run as opts.keep: [{kind, label, ground, box, parts}], with the parts still in the track.
  // The engine returns them among its parts again, blended in at the edges, in a group with kept: true.
  const canKeep = () => !!root.TM.autodecoLand.KEEPS;
  function kept(had, zone) {
    const v = canKeep() && versionNow(had);
    if (!v) return null;
    const have = new Set(had.deco.filter((p) => engine.inArea(p, zone)).map(dkey)),
      out = [];
    for (const g of v.keep) {
      const parts = g.parts.filter((p) => have.has(dkey(p)));
      if (parts.length) out.push({ kind: g.kind, label: g.label, ground: g.ground, box: g.box, parts });
    }
    return out.length ? out : null;
  }

  // ---- test runs of this route ----
  // A run only counts on the route it was driven on: the road, gates and their orders as they were when it started.
  const runRoute = new WeakMap();
  let testRoute = null,
    wantedRun = false, // Test was started from the question, so the panel comes back with the result
    testing = false,
    job = null, // the decoration being made
    placing = false;
  function routeSig() {
    const road = [];
    for (const p of trackParts()) if (engine.isRoad(p.id)) road.push([pkey(p), p.cp ?? '', p.so ?? ''].join(','));
    return road.sort().join(';');
  }
  function runHere() {
    const sig = routeSig();
    return self.TM.tools?.bestLine?.((r) => runRoute.get(r) === sig) ?? null;
  }
  // Decorate's button: straight on with a finished run of this route, else the question.
  function askOrDecorate() {
    if (job || placing) return;
    const run = runHere();
    if (run?.finished) return decorate();
    ask(run ? 'unfinished' : 'none');
  }
  function ask(why) {
    if (!ui) return;
    ui.asking = why;
    if (why) {
      ui.askText.textContent =
        (why == 'unfinished' ? "Your test run didn't reach the finish. " : 'You have no test run of this route. ') +
        'Without one Auto deco guesses where you drive and can put ground or a tree in your way. Drive to the finish first?';
      status('');
    }
    sync();
  }
  function testRun() {
    const b = [...document.querySelectorAll('.editor-ui button')].find((b) => !b.closest('.be-ad, .be-runs') && b.querySelector('img[src$="images/test.svg"]'));
    if (!b) return status('Press Test at the top, drive to the finish, then press Decorate.');
    ask(null);
    wantedRun = true;
    ui.panel.hidden = true;
    refresh();
    document.activeElement?.blur?.(); // the driving keys must not press a button here
    b.click();
  }

  // A fresh random layout every time: the seed only exists so one run is consistent with itself.
  const freshSeed = () => {
    try {
      return crypto.getRandomValues(new Uint32Array(1))[0] || 1;
    } catch {
      return 1 + Math.floor(Math.random() * 4294967295);
    }
  };

  // ---- making it ----
  // The track is left alone until the whole decoration is there. What it was made for (the track's own parts and the test
  // run) is looked at meanwhile. When the road or the run changes, or something is gone, it starts again for the track as it
  // is now. Anything else built meanwhile keeps its room when the decoration is placed.
  function decorate() {
    if (!editor()?.scene()) return status('Open a track in the editor first.');
    if (job || placing) return;
    ask(null);
    prefs.seed = freshSeed();
    save();
    const { scene, blocks, land, terrain, prompt, amount, precision, road, banner, seed } = prefs;
    start({ theme: themeNow(), scene, blocks, land, terrain, prompt, amount: AMOUNTS[amount][1], precision: PRECISION[precision][1], road: road == 'on', banner: banner == 'on' && blocks != 'stock', seed }, theArea());
  }
  // The track without the decoration that is to be replaced. With an area only what is inside it is: the rest of it stays,
  // as part of the track. Its road is in its own colours here.
  function sorted(zone) {
    const all = trackParts(),
      had = lastDeco(all),
      inside = (p) => engine.inArea(p, zone),
      gone = new Set(had.deco.filter(inside).map(dkey)),
      was = unpaint(had.paint);
    return {
      all,
      had,
      own: all.filter((p) => !gone.has(dkey(p))).map((p) => ({ ...p, color: was(p) })),
      stay: { deco: had.deco.filter((p) => !gone.has(dkey(p))), paint: had.paint.filter((p) => !inside(p)) },
    };
  }
  const partKey = (p) => [pkey(p), p.cp ?? '', p.so ?? ''].join();
  function outdated(j) {
    const own = sorted(j.zone).own,
      now = new Set(own.map(partKey));
    return own.some((p) => engine.isRoad(p.id) && !j.own.has(partKey(p))) || [...j.own].some((k) => !now.has(k));
  }
  // A run that did not finish is no reason to start again: it says little that the road does not.
  const runSig = (run) => (run?.finished ? JSON.stringify([run.finished, run.pts.length, run.pts.at(-1)]) : '');
  // Not on screen as this player's track: it is being driven, or another builder's is shown in its place (nsws_watch.js).
  const away = () => testing || !!self.__beWatch?.active();

  function start(look, zone, note) {
    const scene = editor().scene(),
      { own, had } = sorted(zone),
      run = runHere();
    const j = (job = { scene, look, zone, note, edits: scene.__beSig(), own: new Set(own.map(partKey)), at: new Set(own.map(pkey)), run: runSig(run), drove: run && (run.finished ? 'all' : 'part'), share: 0, result: null, worker: null, timer: setInterval(watch, 600) });
    show(0, 'Starting');
    status('');
    sync();
    ui.workBox.scrollIntoView({ block: 'nearest' }); // the panel scrolls on a small screen
    const opts = { ...look, env: scene.getTrackData().environment, area: zone ?? undefined, run: run?.pts, partial: !!run && !run.finished, keep: kept(had, zone) ?? undefined };
    j.oursKept = look.blocks == 'stock' && !!opts.keep?.some((g) => g.parts.some((p) => p.id >= 1000));
    make(j, own, opts).then(
      (res) => {
        if (job !== j) return;
        j.result = res;
        show(1, away() ? 'Ready: it is placed when you are back in the editor' : 'Placing it');
        setTimeout(watch, 60); // after the page has drawn that
      },
      (e) => {
        if (job !== j) return;
        console.error('Auto deco:', e);
        stop();
        status('Auto deco failed, so nothing was changed: ' + e.message);
      },
    );
  }
  function stop() {
    if (!job) return;
    clearInterval(job.timer);
    job.worker?.terminate();
    job = null;
    refresh();
  }

  // The engine in a worker, or here in the page, a step at a time, where a worker cannot start.
  function make(j, parts, opts) {
    const progress = (share, text) => job === j && show(share * 0.98, text);
    const here = async () => {
      const work = engine.steps(parts, { ...opts, progress });
      for (let last = 0; ; ) {
        if (performance.now() - last > 60) {
          await new Promise((r) => setTimeout(r, 30));
          if (job !== j) return null;
          last = performance.now();
        }
        const s = work.next();
        if (s.done) return s.value;
      }
    };
    return new Promise((res, rej) => {
      let loaded = false;
      const instead = (e) => {
        console.warn('Auto deco: no worker here, so the page does it:', e);
        j.worker?.terminate();
        j.worker = null;
        here().then(res, rej);
      };
      try {
        j.worker = new Worker(WORKER);
        j.worker.onmessage = ({ data: d }) => {
          if (d.failed != null) return d.loaded ? rej(new Error(d.failed)) : instead(d.failed);
          loaded = true;
          if (!d.done) return progress(d.progress, d.text);
          j.worker.terminate();
          j.worker = null;
          res(d.done);
        };
        j.worker.onerror = (e) => {
          e.preventDefault();
          loaded ? rej(new Error(e.message || 'it ran out of room')) : instead(e.message || 'not loaded');
        };
        const files = [...document.scripts].map((s) => s.src).filter((u) => /\/tm_(parts|runtime|autodeco\w*)\.js([?#]|$)/.test(u));
        j.worker.postMessage({ files, parts, opts });
      } catch (e) {
        instead(e);
      }
    });
  }

  const QUIET = 2500; // milliseconds without a change
  // Looks after the job: a change to the track starts it again, and what is ready is placed.
  function watch() {
    const j = job;
    if (!j) return;
    if (!ui || editor()?.scene() !== j.scene) return stop();
    if (away()) return;
    const edits = j.scene.__beSig(),
      run = runSig(runHere());
    if (edits != j.edits || run != j.run) {
      if (edits != j.edits) {
        // Still building: wait until it is quiet for a moment.
        if (edits != j.seen) (j.seen = edits), (j.quiet = Date.now());
        if (Date.now() - j.quiet < QUIET) return;
      }
      if (run != j.run || outdated(j)) {
        const note = run != j.run ? 'Started again, with your new test run' : 'Started again for the track as it is now. Changing the road or deleting something does that, adding other blocks does not';
        stop();
        return start(j.look, j.zone, note);
      }
      j.edits = edits;
    }
    if (j.result) finish(j);
  }

  function finish({ scene, look, zone, drove, at: made, oursKept, result: res }) {
    stop();
    if (res.message) return status(res.message);
    try {
      const { all, had, stay } = sorted(zone),
        stayAt = new Set(stay.deco.map(pkey)),
        at = new Set([...made].filter((k) => !stayAt.has(k))),
        last = versions.at(-1)?.own;
      if (isThere(had) && !stateNow() && !versionNow(had)) versions.push(found = { data: pack(had.deco), paint: had.paint, name: 'The decoration from before', before: true, own: at, groups: [], keep: new Set() });
      const v = {
        name: res.stats.story,
        look: [engine.THEMES[look.theme].label, SCENES[look.scene], Object.values(AMOUNTS).find((a) => a[1] == look.amount)[0], `${Object.values(PRECISION)[look.precision ?? 2][0]} precision`, ...(root.TM.autodecoSmooth ? [`${TERRAIN[look.terrain] ?? 'Blocky'} terrain`] : []), ...(look.blocks == 'stock' ? ['stock blocks'] : look.land == 'stock' ? ['stock terrain'] : []), ...(look.road ? ['road color matched'] : []), ...(look.banner ? ['checkpoint color matched'] : []), ...(zone ? ['an area'] : []), ...(look.prompt.trim() ? [`"${look.prompt.trim()}"`] : [])].join(', '),
        seed: look.seed,
        own: last?.size == at.size && [...at].every((k) => last.has(k)) ? last : at, // mostly the same, so mostly one list
        groups: named(res.groups ?? []),
      };
      v.keep = new Set(v.groups.filter((g) => g.kept));
      const more = stay.deco.reduce((n, p) => Math.max(n, p.thing ?? 0), 0);
      const want = [...stay.deco, ...res.add.map((p, i) => ({ ...p, thing: res.things[i] && res.things[i] + more }))];
      v.data = pack(want);
      v.paint = [...stay.paint, ...(res.paint ?? [])];
      const d = swap(scene, all, had, { deco: want, paint: v.paint }, v, at);
      versions.push(v);
      if (versions.length > MOST) versions.shift();
      saveVersions();
      const line = !drove ? 'Guessed the route, so check the jumps and corners.' : drove == 'all' ? 'Fitted to your best test run.' : "Kept clear of the run that didn't finish and guessed the rest.";
      const none = (res.stats.noRoom ?? '').split(', '),
        heard = (res.stats.builtText ?? res.stats.heard ?? '').split(', ').filter((w) => w && !none.includes(w)).join(', ');
      status(`${v.name}: ${res.add.length - d.leftOut} parts${zone ? ' in the area' : ''}${d.removed ? `, replacing the last decoration${zone ? ' there' : ''}` : ''}.${leftOut(d)}${!look.road ? '' : d.painted ? ' The road is painted to match.' : ' The road has fitting colors already.'}${!look.banner ? '' : d.banner ? ` The checkpoints are ${self.TM.cpName(d.banner).toLowerCase()} now.` : ' The checkpoints keep their colors.'} ${line}${heard ? ` Built around: ${heard}.` : ''}${res.stats.noRoom ? ` No room here for: ${res.stats.noRoom}.` : ''}${res.stats.not ? ` Not possible: ${res.stats.not}.` : ''}${res.stats.missed ? ` Not known: ${res.stats.missed}.` : ''}${oursKept ? ' What you kept has Better Editor blocks, which the main game does not load.' : ''} Undo takes it all back.`);
    } catch (e) {
      console.error('Auto deco:', e);
      status('Auto deco failed: ' + e.message);
    }
    refresh();
  }
  // Two villages are "Village" and "Village 2".
  function named(groups) {
    const seen = {};
    for (const g of groups) {
      const name = g.label ?? (g.kind[0].toUpperCase() + g.kind.slice(1)).replace(/[-_]/g, ' ');
      seen[name] = (seen[name] ?? 0) + 1;
      g.title = seen[name] > 1 ? name + ' ' + seen[name] : name;
    }
    return groups;
  }

  function remove() {
    const scene = editor()?.scene();
    if (!scene || job || placing || away()) return;
    const zone = theArea(),
      all = trackParts(),
      had = lastDeco(all);
    if (!isThere(had)) return status('Nothing from Auto deco to remove in this track.');
    const outside = (p) => !!zone && !engine.inArea(p, zone),
      rest = { deco: had.deco.filter(outside), paint: had.paint.filter(outside) };
    if (rest.deco.length == had.deco.length && rest.paint.length == had.paint.length) return status('Nothing from Auto deco in the area.');
    const d = swap(scene, all, had, rest, null, new Set(all.map(pkey)));
    const did = [...(d.removed || !d.road ? [`Removed ${d.removed} parts`] : []), ...(d.road ? ['gave the track its own colors back'] : [])].join(' and ');
    status(`${did[0].toUpperCase()}${did.slice(1)}${zone ? ' in the area' : ''}. Undo brings it back.`);
    refresh();
  }

  // ---- the area ----
  // Picked with the copy tool: one corner, then the opposite one. Only its sides matter; it reaches every layer.
  function showArea() {
    try {
      self.__beAreaBox?.(theArea());
    } catch (e) {
      console.warn('Auto deco:', e);
    }
  }
  function pickArea() {
    const E = self.__beAssetEditor;
    if (!E || !ui) return;
    stopPick(false);
    self.__beAreaPicking = true;
    ask(null);
    ui.panel.hidden = true;
    E.select();
    hint = document.createElement('div');
    hint.className = 'be-ad-hint';
    const text = document.createElement('span');
    text.textContent = 'Pick the area to decorate: click one corner, then the opposite corner.';
    hint.append(text, btn('Cancel', '', () => stopPick(true)));
    (document.querySelector('#ui') ?? document.body).appendChild(hint);
    // Escape (or another tool) ends the copy tool's selection without a pick.
    pickTimer = setInterval(() => {
      if (self.__beAreaPicking && !E.selecting()) stopPick(true);
    }, 150);
    refresh();
  }
  function stopPick(cancelled) {
    clearInterval(pickTimer);
    pickTimer = null;
    if (self.__beAreaPicking && cancelled) self.__beAssetEditor?.cancel();
    self.__beAreaPicking = false;
    hint?.remove();
    hint = null;
    if (cancelled && ui) {
      if (!area) where = 'all';
      ui.panel.hidden = false;
      refresh();
    }
  }
  self.__beAreaPicked = (box) => {
    stopPick(false);
    area = box;
    where = 'area';
    if (ui) {
      ui.panel.hidden = false;
      status('');
      refresh();
    }
  };

  const save = () => store.set(KEY, prefs);

  function addCSS() {
    css = document.createElement('style');
    css.textContent = `
.be-ad { display: inline-block; position: relative; vertical-align: top; margin: -1px 0 0 -6px; }
.be-ad [hidden] { display: none !important; }
.be-ad > .be-ad-tab { padding: 6px 7px 6px 16px; clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%); background: var(--surface-secondary-color); pointer-events: auto; }
.be-ad > .be-ad-tab > .button { white-space: nowrap; }
.be-ad > .be-ad-tab > .button.open { background-color: var(--button-hover-color); }
.be-ad > .be-ad-panel { position: absolute; left: 0; top: calc(100% + 6px); box-sizing: border-box; width: 520px; overflow-y: auto;
  scrollbar-width: thin; padding: 12px 26px 14px 14px; clip-path: polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%); color: var(--text-color); background-color: var(--surface-color);
  pointer-events: auto; font-size: 21px; }
.be-ad > .be-ad-tab > .button.busy { background-image: linear-gradient(#7272c2, #7272c2); background-repeat: no-repeat; background-position: 0 100%; background-size: var(--done, 0%) 5px; }
.be-ad-panel > .be-ad-title { font-size: 26px; margin: 0 0 4px 0; }
.be-ad-panel > .be-ad-h { margin: 10px 0 4px 0; padding-bottom: 2px; border-bottom: 1px solid rgba(255, 255, 255, 0.9); font-size: 16px; font-style: italic; opacity: 0.75; }
.be-ad-panel > .be-ad-words { box-sizing: border-box; width: 100%; margin: 4px 0; padding: 7px 10px; border: none; font: inherit; font-size: 19px; color: var(--text-color); background-color: var(--button-color, rgba(0, 0, 0, 0.3)); outline: none; user-select: text; }
.be-ad-panel > .be-ad-words { display: block; resize: none; line-height: 1.3; }
.be-ad-heard { font-size: 17px; line-height: 1.35; user-select: text; }
.be-ad-heard > p { margin: 3px 0; overflow-wrap: anywhere; }
.be-ad-heard > .no { opacity: 0.7; }
.be-ad-chips { display: flex; flex-wrap: wrap; gap: 5px; margin: 6px 0 2px; }
.be-ad-chips > .button { font-size: 15px; padding: 4px 9px; margin: 0; white-space: normal; text-align: left; }
.be-ad-panel > .be-ad-words:focus { box-shadow: inset 0 0 4px #fff; }
.be-ad-panel > .be-ad-words::placeholder { color: inherit; opacity: 0.55; }
.be-ad-panel > .be-ad-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 5px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.08); }
.be-ad-panel .be-ad-seg { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0; }
.be-ad-panel .be-ad-seg > .button { margin: 0 0 0 -2px; padding: 4px 14px; font-size: 19px; }
.be-ad-panel .be-ad-seg > .button.on { background-color: var(--button-hover-color); box-shadow: inset 0 0 4px #fff; }
.be-ad-panel .be-ad-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
.be-ad-panel .be-ad-foot > .button { padding: 5px 18px; font-size: 20px; white-space: nowrap; }
.be-ad-panel .be-ad-foot > .button.primary { box-shadow: inset 0 -3px 0 #7272c2; }
.be-ad-panel > .be-ad-ask > p { margin: 12px 0 0 0; font-size: 19px; line-height: 1.35; white-space: normal; }
.be-ad-panel > .be-ad-row > .button { margin: 0; padding: 4px 14px; font-size: 19px; white-space: nowrap; }
.be-ad-hint { position: absolute; left: 50%; top: 130px; transform: translateX(-50%); z-index: 5; display: flex; align-items: center; gap: 14px; max-width: calc(100vw - 40px); padding: 8px 10px 8px 18px;
  color: var(--text-color); background-color: var(--surface-color); pointer-events: auto; font-size: 20px; }
.be-ad-hint > .button { margin: 0; padding: 4px 14px; font-size: 19px; }
.be-ad-work { margin-top: 12px; }
.be-ad-work > .be-ad-row { display: flex; align-items: center; gap: 12px; font-size: 19px; line-height: 1.3; }
.be-ad-work .be-ad-doing { flex: 1; min-width: 0; white-space: normal; }
.be-ad-work .be-ad-share { min-width: 2.6em; text-align: right; font-variant-numeric: tabular-nums; }
.be-ad-work .button { margin: 0; padding: 4px 14px; font-size: 19px; }
.be-ad-bar { position: relative; overflow: hidden; height: 12px; margin-top: 8px; background-color: rgba(0, 0, 0, 0.35); clip-path: polygon(0 0, 100% 0, calc(100% - 6px) 100%, 0 100%); }
.be-ad-bar > i { display: block; width: 100%; height: 100%; background-color: #7272c2; transform: scaleX(0); transform-origin: left; transition: transform 0.7s ease-out; }
.be-ad-bar > i.new { transition: none; }
.be-ad-bar::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.28), transparent) no-repeat 0 0 / 90px 100%; animation: be-ad-busy 1.6s linear infinite; }
@keyframes be-ad-busy { from { background-position: -90px 0; } to { background-position: calc(100% + 90px) 0; } }
@media (prefers-reduced-motion: reduce) { .be-ad-bar::after { display: none; } }
/* The editor draws itself small on a phone (--px: a pixel of its screen). What is needed while it works keeps a size there that can be read and hit. */
.be-ad-work > .be-ad-row, .be-ad-work .button { font-size: max(19px, calc(var(--px) * 13)); }
.be-ad-work .button { min-width: calc(var(--px) * 64); min-height: min(calc(var(--px) * 40), 120px); }
.be-ad-bar { height: max(12px, calc(var(--px) * 6)); }
.be-ad-foot > .button, .be-ad-past > .button { min-height: min(calc(var(--px) * 28), 80px); }
.be-ad-note { margin: 8px 0 0 0; font-size: 17px; line-height: 1.35; opacity: 0.75; white-space: normal; }
.be-ad-panel > .be-ad-past { display: flex; align-items: center; gap: 12px; padding: 5px 0; }
.be-ad-past > .button, .be-ad-keep .button { flex: none; margin: 0; padding: 4px 14px; font-size: 19px; }
.be-ad-past > div { flex: 1; min-width: 0; font-size: 19px; line-height: 1.25; text-align: center; white-space: normal; }
.be-ad-past small { display: block; font-size: 16px; opacity: 0.7; overflow-wrap: anywhere; }
.be-ad-keep { max-height: 220px; overflow-y: auto; scrollbar-width: thin; }
.be-ad-keep > .be-ad-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 6px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); }
.be-ad-keep > .be-ad-row.lit { background-color: rgba(125, 255, 168, 0.16); }
.be-ad-keep .button.on { background-color: var(--button-hover-color); box-shadow: inset 0 0 4px #fff; }
.be-ad-panel > .be-ad-route, .be-ad-panel > .be-ad-status { margin: 8px 0 0 0; font-size: 17px; line-height: 1.35; opacity: 0.85; white-space: normal; }
`;
    document.head.appendChild(css);
  }

  const btn = (label, cls, fn, title) => {
    const b = document.createElement('button');
    b.className = 'button' + (cls ? ' ' + cls : '');
    b.textContent = label;
    if (title) b.title = title;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      fn();
    });
    return b;
  };
  const seg = (options, get, set) => {
    const box = document.createElement('div');
    box.className = 'be-ad-seg';
    const bs = Object.entries(options).map(([k, label]) => {
      const b = btn(label, '', () => {
        set(k);
        save();
        refresh();
      });
      b.dataset.k = k;
      box.appendChild(b);
      return b;
    });
    box.sync = () => bs.forEach((b) => b.classList.toggle('on', b.dataset.k == get()));
    return box;
  };
  const row = (label, control) => {
    const r = document.createElement('div');
    r.className = 'be-ad-row';
    const l = document.createElement('span');
    l.textContent = label;
    r.append(l, control);
    return r;
  };

  function makeUI() {
    css ?? addCSS();
    const rootEl = document.querySelector('#ui > .editor-ui') ?? document.querySelector('.editor-ui');
    const top = rootEl?.querySelector('.top');
    const anchor = top?.querySelector('.be-as-tab') ?? top?.querySelector('.be-runs') ?? top?.querySelector('.track-settings-container');
    if (!anchor) return null;
    const box = document.createElement('div');
    box.className = 'be-ad';
    const tabWrap = document.createElement('div');
    tabWrap.className = 'be-ad-tab';
    const panel = document.createElement('div');
    panel.className = 'be-ad-panel';
    panel.hidden = true;
    const tab = btn('Auto deco', '', () => {
      panel.hidden = !panel.hidden;
      ask(null);
      refresh();
    }, 'Decorate the track around its route: land, water, bridges, woods and one scene that fits the whole map');
    tabWrap.appendChild(tab);
    const title = document.createElement('div');
    title.className = 'be-ad-title';
    title.textContent = 'Auto deco';
    const h1 = document.createElement('div');
    h1.className = 'be-ad-h';
    h1.textContent = 'Look';
    const themes = seg(Object.fromEntries(Object.entries(engine.THEMES).map(([k, t]) => [k, t.label])), themeNow, (k) => (picked = k));
    const scenes = seg(SCENES, () => prefs.scene, (k) => (prefs.scene = k));
    scenes.title = 'What the map is about: herds of creatures, a town, or castles and ruins';
    const blocks = seg(BLOCKS, () => prefs.blocks, (k) => (prefs.blocks = k));
    blocks.title = "On: Better Editor's trees, rocks and water too. Off: only blocks the main game has, so the decoration loads there";
    // With our blocks off altogether, the ground and the checkpoints have none either: those rows then show Off and cannot be
    // changed.
    const ours = (control) => {
      const mark = control.sync;
      control.sync = () => {
        mark();
        for (const b of control.children) b.disabled = prefs.blocks == 'stock';
      };
    };
    const land = seg(BLOCKS, () => (prefs.blocks == 'stock' ? 'stock' : prefs.land), (k) => (prefs.land = k));
    land.title = "On: Better Editor's hills and water in the ground too. Off: the ground is built from the main game's blocks only";
    ours(land);
    const terrain = seg(TERRAIN, () => prefs.terrain, (k) => (prefs.terrain = k));
    const road = seg(ROAD, () => prefs.road, (k) => (prefs.road = k));
    road.title = 'On: the road gets the color that suits the scene, at its start, checkpoints and finish too. The yellow banners over the checkpoints stay as they are. Remove gives the road its own color back';
    const banner = seg(ROAD, () => (prefs.blocks == 'stock' ? 'off' : prefs.banner), (k) => (prefs.banner = k));
    banner.title = 'On: the banners over the checkpoints of the route get one color that suits the scene, never the finish. The road under them keeps its color. Off: the banners stay yellow. Such a track needs Better Editor';
    ours(banner);
    // Typing here must not reach the editor's keys: the box stops them all (below).
    const words = document.createElement('textarea');
    words.rows = 3;
    words.className = 'be-ad-words';
    words.maxLength = 400;
    words.spellcheck = false;
    words.placeholder = 'Tokyo, or: a snowy village by a lake, no bridges';
    words.title = 'Say what you want in your own words, or leave it empty. The track and a new seed still decide the rest';
    words.value = prefs.prompt ?? '';
    const places = root.TM.autodecoPlaces,
      heard = document.createElement('div');
    heard.className = 'be-ad-heard';
    heard.setAttribute('aria-live', 'polite');
    const hear = () => {
      heard.replaceChildren();
      const text = words.value.trim();
      heard.hidden = !text || !places;
      if (heard.hidden) return;
      const t = places.tell(places.read(text));
      for (const [cls, label, what] of [['yes', '', t.reading], ['no', 'Not possible: ', t.not], ['no', 'Not known: ', t.unknown], ['no', 'Read as: ', t.fixed]]) {
        if (!what) continue;
        const line = document.createElement('p');
        line.className = cls;
        line.textContent = label + what;
        heard.append(line);
      }
    };
    const typed = () => {
      prefs.prompt = words.value;
      save();
      hear();
    };
    words.addEventListener('input', typed);
    const chips = document.createElement('div');
    chips.className = 'be-ad-chips';
    for (const text of places?.CHIPS ?? [])
      chips.append(
        btn(text, '', () => {
          words.value = text;
          typed();
        }),
      );
    hear();
    words.addEventListener('keydown', (e) => {
      if (e.key == 'Enter' && !e.shiftKey) {
        e.preventDefault();
        words.blur();
        if (!go.disabled) askOrDecorate();
      } else if (e.key == 'Escape') words.blur();
    });
    const h0 = document.createElement('div');
    h0.className = 'be-ad-h';
    h0.textContent = 'Describe your map';
    const wheres = seg({ all: 'Whole map', area: 'An area' }, () => where, (k) => {
      where = k;
      if (k == 'area' && !area) pickArea();
    });
    const areaText = document.createElement('span');
    const areaRow = row('', btn('Select area', '', pickArea, 'Pick the area again: click one corner, then the opposite corner'));
    areaRow.firstChild.replaceWith(areaText);
    const h3 = document.createElement('div');
    h3.className = 'be-ad-h';
    h3.textContent = 'Where';
    const amounts = seg(Object.fromEntries(Object.entries(AMOUNTS).map(([k, [l]]) => [k, l])), () => prefs.amount, (k) => (prefs.amount = k));
    const precisions = seg(Object.fromEntries(Object.entries(PRECISION).map(([k, [l]]) => [k, l])), () => prefs.precision, (k) => (prefs.precision = k));
    precisions.title = 'How finely the map is worked out. Low: fewer parts, for slow computers. Ultra high: more plants, houses and detail, but more parts';
    const h2 = document.createElement('div');
    h2.className = 'be-ad-h';
    h2.textContent = 'Route';
    const route = document.createElement('p');
    route.className = 'be-ad-route';
    const statusEl = document.createElement('p');
    statusEl.className = 'be-ad-status';
    const foot = document.createElement('div');
    foot.className = 'be-ad-foot';
    const removeBtn = btn('Remove', '', remove, 'Take the last decoration away (one undo step)');
    const go = btn('Decorate', 'primary', askOrDecorate, 'Decorate the track. Every press makes a new random layout and replaces the last decoration');
    foot.append(removeBtn, go);
    removeBtn.title = 'Take the last decoration away, or what of it is in the area (one undo step)';
    // The loading bar, in the buttons' place while a decoration is made.
    const div = (cls, ...inside) => {
      const d = document.createElement('div');
      d.className = cls;
      d.append(...inside);
      return d;
    };
    const doing = div('be-ad-doing'),
      share = div('be-ad-share'),
      fill = document.createElement('i'),
      bar = div('be-ad-bar', fill),
      note = div('be-ad-note');
    bar.setAttribute('role', 'progressbar');
    const workRow = div('be-ad-row', doing, share, btn('Cancel', '', cancel, 'Stop making this one. The track stays as it is'));
    const workBox = div('be-ad-work', workRow, bar, note);
    workBox.hidden = true;
    // Versions, and what of the one in the track to keep.
    const hPast = div('be-ad-h', 'Versions'),
      pastName = document.createElement('span'),
      pastLook = document.createElement('small'),
      back = btn('Back', '', () => step(-1), 'Put the version before in its place (one undo step)'),
      forward = btn('Forward', '', () => step(1), 'Put the version after in its place (one undo step)'),
      past = div('be-ad-past', back, div('', pastName, pastLook), forward);
    const hKeep = div('be-ad-h', 'Keep for the next one'),
      keep = div('be-ad-keep');
    hKeep.title = 'What you keep stays where it is, and the new land and plants grow a little way into its edges';
    // The question, in the buttons' place.
    const askBox = document.createElement('div');
    askBox.className = 'be-ad-ask';
    askBox.hidden = true;
    const askText = document.createElement('p');
    const askFoot = document.createElement('div');
    askFoot.className = 'be-ad-foot';
    askFoot.append(
      btn('Cancel', '', () => ask(null)),
      btn('Decorate anyway', '', () => decorate(), 'Decorate along a guessed route'),
      btn('Test run', 'primary', testRun, 'Start a Test run: drive to the finish, then press Decorate'),
    );
    askBox.append(askText, askFoot);
    panel.append(title, h0, words, heard, chips, h1, row('Theme', themes), row('Scene', scenes), row('Better Editor blocks', blocks), ...(root.TM.autodecoSmooth ? [row('Terrain', terrain)] : []), row('Better Editor terrain', land), row('Match road color', road), row('Match checkpoint color', banner), row('Amount', amounts), row('Precision', precisions), h3, row('Decorate', wheres), areaRow, h2, route, hPast, past, hKeep, keep, foot, workBox, askBox, statusEl);
    box.append(tabWrap, panel);
    anchor.after(box);
    panel.addEventListener('pointerenter', () => refresh()); // undo and redo change what Remove can do
    for (const ev of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'wheel', 'keydown', 'keyup', 'contextmenu']) box.addEventListener(ev, (e) => e.stopPropagation());
    return { box, tab, panel, themes, scenes, blocks, land, terrain, road, banner, wheres, areaRow, areaText, amounts, precisions, route, statusEl, removeBtn, go, foot, askBox, askText, asking: null, said: null, state: null, workBox, doing, share, fill, bar, note, hPast, past, pastName, pastLook, back, forward, hKeep, keep, listed: null };
  }

  function status(text) {
    if (!ui) return;
    ui.statusEl.textContent = text;
    ui.said = stateNow();
    // (Once more when the panel has its new rows: they push the line out of sight.)
    const show = () => ui && ui.statusEl.textContent == text && ui.statusEl.scrollIntoView({ block: 'nearest' });
    if (text) show(), requestAnimationFrame(() => requestAnimationFrame(show));
  }

  // How far the decoration is: in the panel, and on the tab for when the panel is closed.
  function show(share, text) {
    if (!job || !ui) return;
    const fresh = share == 0 && job.share == 0;
    job.share = Math.max(job.share, share);
    const whole = Math.floor(job.share * 100) + '%';
    ui.doing.textContent = text;
    ui.share.textContent = whole;
    ui.fill.classList.toggle('new', fresh); // back to the start at once
    ui.fill.style.transform = `scaleX(${job.share})`;
    ui.bar.setAttribute('aria-valuenow', Math.floor(job.share * 100));
    ui.bar.setAttribute('aria-valuetext', text);
    ui.tab.textContent = whole + ' Auto deco'; // the number first: on a phone other buttons cover the tab's end
    ui.tab.style.setProperty('--done', whole);
  }
  function cancel() {
    stop();
    status('Stopped. Nothing was changed.');
  }

  // Which of the buttons, the question and the loading bar is in their place.
  function sync() {
    if (!ui) return;
    ui.workBox.hidden = !job;
    ui.tab.classList.toggle('busy', !!job);
    ui.askBox.hidden = !!job || !ui.asking;
    ui.foot.hidden = !!job || !!ui.asking;
    ui.note.hidden = !job?.note;
    ui.note.textContent = job?.note ?? '';
    if (!job) ui.tab.textContent = 'Auto deco';
    for (const b of [ui.back, ui.forward, ui.go, ui.removeBtn]) if (job || placing) b.disabled = true;
  }

  function listVersions(had) {
    const now = versionNow(had),
      i = placeOf(now);
    ui.hPast.hidden = ui.past.hidden = versions.length < (now && i >= 0 ? 2 : 1);
    ui.back.disabled = !versions[i - 1];
    ui.forward.disabled = !versions[i + 1];
    ui.pastName.textContent = !now ? `${versions.length} made, none in the track` : i < 0 ? `${now.name}, older than these ${versions.length}` : `${i + 1} of ${versions.length}: ${now.name}`;
    ui.pastLook.textContent = now?.look ?? '';
    ui.past.title = now?.seed ? 'Seed ' + now.seed : '';
    const groups = canKeep() && now && !job ? now.groups : [];
    ui.hKeep.hidden = ui.keep.hidden = !groups.length;
    if (ui.listed === groups || !groups.length) return;
    ui.listed = groups;
    let lit = null;
    const light = (r, g) => {
      lit?.classList.remove('lit');
      lit = r;
      r?.classList.add('lit');
      if (g) self.__beAreaBox?.(g.box);
      else showArea();
    };
    ui.keep.replaceChildren(
      ...groups.map((g) => {
        const b = btn('Keep', '', () => {
          now.keep.has(g) ? now.keep.delete(g) : now.keep.add(g);
          mark();
          saveVersions();
        });
        const mark = () => {
          b.classList.toggle('on', now.keep.has(g));
          b.setAttribute('aria-pressed', now.keep.has(g));
          b.textContent = now.keep.has(g) ? 'Kept' : 'Keep';
        };
        mark();
        const r = row(g.title, b);
        // A finger leaves as soon as it lifts, so its highlight stays until another is touched.
        r.addEventListener('pointerenter', () => light(r, g));
        r.addEventListener('pointerleave', (e) => e.pointerType != 'touch' && light(null));
        b.addEventListener('focus', () => light(r, g));
        b.addEventListener('blur', () => light(null));
        return r;
      }),
    );
  }

  // The panel hangs under its tab, moved left as far as it takes to stay clear of the block categories at the right, and
  // narrower where even that is not enough (phones).
  function fit() {
    if (!ui || ui.panel.hidden) return;
    const { panel, box } = ui,
      side = document.querySelector('.editor-ui > .side .category-panel')?.getBoundingClientRect(),
      at = box.getBoundingClientRect(),
      size = at.width / box.offsetWidth || 1, // the editor draws itself smaller on a small screen
      room = (side?.width ? side.left : innerWidth) - 8;
    panel.style.setProperty('--px', 1 / size + 'px'); // one pixel of the screen
    panel.style.maxWidth = (room - 8) / size + 'px';
    panel.style.maxHeight = (innerHeight - at.bottom) / size - 20 + 'px';
    panel.style.left = Math.max(8 - at.left, Math.min(0, room - at.left - panel.offsetWidth * size)) / size + 'px';
  }
  self.addEventListener('resize', fit);

  function refresh() {
    if (!ui) return;
    ui.tab.classList.toggle('open', !ui.panel.hidden);
    ui.themes.sync();
    ui.amounts.sync();
    ui.precisions.sync();
    ui.scenes.sync();
    ui.blocks.sync();
    ui.land.sync();
    ui.terrain.sync();
    ui.road.sync();
    ui.banner.sync();
    ui.wheres.sync();
    ui.areaRow.hidden = where != 'area';
    ui.areaText.textContent = area ? `${area.x1 - area.x0 + 1} x ${area.z1 - area.z0 + 1} tiles` : 'No area picked';
    showArea();
    ui.state = stateNow();
    if (ui.said !== ui.state) status(''); // it told of a decoration that is undone or redone since
    if (ui.panel.hidden) return sync();
    fit();
    const run = runHere();
    ui.route.textContent = !run
      ? 'No test run of this route yet.'
      : run.finished
        ? 'Uses your best test run: nothing goes where you drove or flew.'
        : "Your test run didn't reach the finish.";
    const had = lastDeco(trackParts());
    ui.removeBtn.disabled = !isThere(had);
    ui.go.disabled = where == 'area' && !area;
    listVersions(had);
    sync();
  }

  function open() {
    stop();
    wantedRun = testing = false;
    forgetVersions();
    testRoute = null;
    where = 'all';
    area = picked = null;
    ui = makeUI();
    // Undo and redo change which decoration is there.
    clearInterval(undoTimer);
    undoTimer = setInterval(() => {
      if (!ui || ui.panel.hidden) return;
      if (stateNow() !== ui.state) refresh();
      else ui.themes.sync(); // (the map's environment may have been changed)
    }, 400);
    refresh();
    recallVersions();
  }
  function close() {
    clearInterval(undoTimer);
    stopPick(false);
    stop();
    forgetVersions();
    try {
      self.__beAreaBox?.(null);
    } catch {}
    ui?.box.remove();
    ui = null;
  }

  // Plain mode (tm_menu.js setPlain) has no Auto deco: its scenery is new blocks. The style sheet there hides the tab.
  self.addEventListener('be-plain', (e) => {
    if (!e.detail || !ui) return;
    try {
      stopPick(false);
      stop();
      ui.panel.hidden = true;
      ask(null);
      refresh();
    } catch (err) {
      console.warn('Auto deco:', err);
    }
  });

  // Opens and closes with the editor's own tools (tm_tools.js), which tools/patch.js hooks into the editor, after the
  // Assets tab (tm_assets.js) so it sits beside it.
  const tools = self.TM.tools;
  if (tools && !tools.__autodeco) {
    tools.__autodeco = true;
    const { open: o, close: c, testStart: s, testEnd: e, loaded: l } = tools;
    // Another track in the open editor: what is being made and the versions belong to the one before.
    tools.loaded = function () {
      stop();
      picked = null;
      forgetVersions();
      status('');
      const out = l.apply(this, arguments);
      refresh();
      recallVersions();
      return out;
    };
    tools.testStart = function () {
      testing = true;
      try {
        testRoute = routeSig();
      } catch (err) {
        testRoute = null;
        console.warn('Auto deco:', err);
      }
      try {
        stopPick(false);
        self.__beAreaBox?.(null); // not in the way while driving; refresh() draws it again
      } catch {}
      return s.apply(this, arguments);
    };
    tools.testEnd = function () {
      const out = e.apply(this, arguments);
      testing = false;
      try {
        if (testRoute != null) for (const r of tools.runs()) if (!runRoute.has(r)) runRoute.set(r, testRoute);
        testRoute = null;
        if (ui) {
          if (ui.asking) ask(null);
          if (wantedRun) {
            ui.panel.hidden = false;
            status(runHere()?.finished ? 'Got your test run. Press Decorate.' : "That run didn't reach the finish.");
          }
          refresh();
        }
        wantedRun = false;
      } catch (err) {
        console.warn('Auto deco:', err);
      }
      return out;
    };
    tools.open = function () {
      const out = o.apply(this, arguments);
      try {
        open();
      } catch (e) {
        console.warn('Auto deco:', e);
      }
      return out;
    };
    tools.close = function () {
      try {
        close();
      } catch {}
      return c.apply(this, arguments);
    };
  }
})();
