function lotBrush(canvas,cx,cy) {
    const ctx = canvas.getContext("2d");
    ctx.scale(5,5);
    ctx.translate(cx,cy);
    const face = (color,...points) => {
        ctx.beginPath();
        for (const [a,b,z] of points) ctx.lineTo(a-b,.6*(a+b)-z);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
    };
    function block(x,y,w,d,z,h,front,side,top) {
        const a=x+w,b=y+d,t=z+h;
        face(front,[x,b,z],[a,b,z],[a,b,t],[x,b,t]);
        face(side,[a,y,z],[a,b,z],[a,b,t],[a,y,t]);
        face(top,[x,y,t],[a,y,t],[a,b,t],[x,b,t]);
    }
    return {ctx,face,block};
}

// Original housing sprites, drawn once at 5× for the same cropped-sheet pipeline as the catalog.
function cityHome(floors) {
    const row = floors === 3;
    const canvas = document.createElement("canvas");
    const width = 54, height = row ? 49 : 65;
    canvas.width = width*5;
    canvas.height = height*5;
    const {face,block} = lotBrush(canvas,27,height-16);
    const stone = ["#b9aaa0","#796f67","#ebdeca"];
    const trim = ["#eee2ca","#aa9c8d","#fff4db"];
    const teal = ["#396263","#263f48","#79a392"];
    block(-13,-13,26,26,0,.7,"#655340","#504337","#849353");
    block(-3,7,6,6,.7,.1,...stone);
    const wall = row ? ["#b56649","#764334","#ab6b57"] : ["#ebcea3","#ad6444","#dbb890"];
    const pitch = row ? 6 : 6.7;
    const roof = 1+floors*pitch;
    block(-11,-8,22,16,.7,roof-.7,...wall);
    for (let i=0;i<floors;i++) {
        const z=1+pitch*i;
        if (row) block(-11,8,22,.12,z+.5,5.5,"#af6446","#79402d","#df9f70");
        block(-11.3,-8.3,22.6,16.6,z,.55,...stone);
        for (let j=0;j<4;j++) {
            const x=-9.8+j*5.25;
            const door = !i && (row ? j===0 || j===3 : j===1 || j===2);
            const bottom = z+(door ? .2 : 1.5);
            block(x,8,3.35,.28,bottom,door?4.9:3.45,...trim);
            block(x+.24,8.28,2.87,.08,bottom+.25,door?4.4:2.96,...teal);
            block(x+.4,8.37,1.13,.03,bottom+.58,2.25,(i+j)%5 ? "#749198":"#ffcd77","#31424b","#e5dfcf");
            if (door) {
                block(x-.4,8.4,4.2,2.8,.72,.52,...stone);
                block(x-.7,11.2,4.8,1.55,.72,.24,...trim);
                block(x+2.5,8.45,.4,.2,2.9,.4,"#ffd179","#c68b40","#fff3c1");
                if (row) block(x-.55,8,4.5,2.2,6,.64,...teal);
            }
            if (i && !row && (j===0 || j===3)) {
                block(x-.25,8,3.9,.4,z+1,3.8,"#33464c","#35414c","#4b5556");
                block(x+.2,8.4,2.7,.2,z+1,3.5,"#637f83","#33494c","#819c9a");
                block(x-.44,8,4.25,1.95,z+.45,.48,...trim);
                block(x-.44,9.73,4.25,.23,z+.93,.98,...teal);
                for (let k=0;k<4;k++) block(x+k,9.95,.14,.1,z+1,.95,...stone);
            }
        }
        for(let j=0;j<3;j++) {
            const y=-6.7+5*j;
            block(11,y,.3,3,z+1.5,3.25,...teal);
            block(11.31,y+.3,.1,1.1,z+1.8,2.52,"#7d9191",i===2?"#f4c787":"#546977","#b2afa2");
            block(11,y-.3,.76,3.6,z+1.25,.35,...trim);
        }
    }
    if (row) {
        // Twin gables and independent stoops along the sunny side.
        for (const x of [-11,0]) {
            face("#d28356",[x,8,roof],[x+11,8,roof],[x+5.5,8,roof+6]);
            for (const side of [-1,1]) {
                const ridge=x+5.5, edge=ridge+side*5.9;
                face(side<0?"#647686":"#324956",[ridge,-8.6,roof+6.5],[ridge,8.8,roof+6.5],[edge,8.8,roof],[edge,-8.6,roof]);
                face("#ffe0aa",[ridge,8.8,roof+6.5],[ridge,8.8,roof+5.7],[edge,8.8,roof-.8],[edge,8.8,roof]);
            }
            block(x+4.65,8,1.7,.3,roof+.7,1.85,...teal);
            block(x+7,-4,1.5,2,roof+3,4,...wall);
            block(x+6.8,-4.2,1.9,2.4,roof+7,.5,...trim);
        }
        for (const x of [-4,-2,0,2]) block(x,10,2,2,.7,1.7,...teal);
        return canvas;
    }
    // Glazed entrance, striped canopy and a rooftop water tank.
    block(-5,8,9.45,2.8,6.1,.6,...teal);
    for(let x=-5;x<4;x+=2)block(x,8,1,2.8,6.7,.12,...trim);
    for(const x of [-5,4])block(x,10,.32,.32,1,5.1,...stone);
    for(const z of [8,21,34]) block(11.45,-7,.85,13,z,.35,...trim);
    block(-11.7,-8.7,23.4,17.4,roof,1,...trim);
    block(-10.8,-7.8,21.6,15.6,roof+1,.15,"#585958","#394548","#696968");
    block(-7,-5,6,5,roof+1,2.4,...stone);
    block(-7.3,-5.3,6.6,5.6,roof+3.4,.4,...trim);
    for (let j=0;j<3;j++) block(-6+j*1.5,0,.75,.2,roof+1.4,1.2,...teal);
    block(4,2,4,3,roof+1,3.6,...teal);
    block(3.7,1.7,4.6,3.6,roof+4.6,.42,...trim);
    for(let i=0;i<3;i++) block(1+i*2,-5,1.85,5,roof+1,.55,...teal);
    for (let j=0;j<12;j++) {
        const x=j<6 ? -11+j : j;
        block(x,10,1.32,1.8,.7,1.2+j%3*.31,"#476639","#354a2e",j%2?"#86a040":"#6d8d45");
    }
    return canvas;
}

// Static garden sprites and foreground lot details use the map's 1 : 0.6 projection.
function lotArt(kind) {
    const canvas=document.createElement("canvas");
    canvas.width=320;
    canvas.height=260;
    const {ctx,block,face}=lotBrush(canvas,32,33);
    const grass=["#6d8848","#526843","#95b65a"];
    const sand=["#cfaf78","#ae895b","#efd39a"];
    const wood=["#9a4828","#703822","#e29b56"];
    const iron=["#294b54","#25404a","#50717a"];
    const leaf=["#458156","#23604f","#83ba5f"];
    function bench(x,y) {
        for (const i of [0,8]) block(x+i,y,1,2.6,1,2.4,...iron);
        block(x,y,9,.55,3,2.7,...wood);
        block(x-.4,y,9.8,3,2.7,.65,...wood);
        block(x-.3,y,9.6,.8,5.5,.45,...sand);
    }
    function shrub(x,y,z,r,color) {
        ctx.fillStyle=color;
        ctx.beginPath();
        ctx.ellipse(x-y,.6*(x+y)-z,r,r*.85,0,0,Math.PI*2);
        ctx.fill();
    }
    if (kind==="bench") {
        bench(-3,11.5);
        block(7,11,2.6,2.6,.7,2,...wood);
        shrub(8,12,3.6,2.1,"#5f913c");
        shrub(8,12,5,.95,"#ffe370");
    } else if (kind==="path") {
        for (let j=0;j<4;j++) for(let i=0;i<4;i++) {
            block(-6+i*3,8.9+j*1.7,2.83,1.56,1,.25,"#99382a","#a04334",(i+j)%2?"#dc7048":"#ea9860");
        }
        for (const x of [-7,6]) block(x,9,1,6.4,1,.52,...sand);
    } else if (kind==="court") {
        for (const [x,y] of [[-9,8],[9,8],[11,0]]) {
            block(x,y,1,1,1,7,...wood);
            shrub(x,y,9,5,"#316744");
            shrub(x-1,y,10,4.2,"#619c46");
            shrub(x-1,y+1,11,2.6,"#97bf4e");
            shrub(x,y+2,10,1,"#ffcb57");
        }
    } else if (kind==="freight") {
        for (const [x,y,z] of [[7,10,1],[11,10,1],[8,10,4.6]]) {
            block(x,y,3.8,3.6,z,3.6,...wood);
            block(x+1.4,y,.65,3.7,z,3.68,...sand);
        }
    } else if (kind==="awning") {
        for (let i=0;i<6;i++) {
            const x=-7+i*2;
            const color=i%2?"#fff1cf":"#b94737";
            face(color,[x,9,8],[x+2,9,8],[x+2,13,6.5],[x,13,6.5]);
            block(x,13,2,.2,5.6,.95,color,"#784537",color);
        }
    } else {
        block(-13,-13,26,26,0,1,...grass);
        if (kind==="grove") {
            for (let i=0;i<13;i++) block(-13+2*i,4+Math.sin(i*.55)*2,2.1,3.4,1,.1,...sand);
            for (const [x,y,h] of [[-9,-5,17],[-2,-9,22],[7,-4,15],[-7,2,12]]) {
                block(x,y,1.2,1.2,1,5,...wood);
                for (let i=0;i<3;i++) {
                    const z=4+i*h*.2,r=4.8-i*.86,t=[x,y,z+h*.52];
                    face("#194f42",[x-r,y+r,z],[x+r,y+r,z],[x+r,y-r,z],[x-r,y-r,z]);
                    face(i===2?"#549155":"#387646",[x-r,y+r,z],[x+r,y+r,z],t);
                    face("#235941",[x+r,y+r,z],[x+r,y-r,z],t);
                }
            }
        } else {
            const beds=kind==="garden";
            if (beds) {
                block(-2,-12,4,25,1,.2,...sand);
                block(-10,7,20,4,1,.2,...sand);
                bench(-5,-11);
                for (const x of [-10,10]) {
                    shrub(x,-9,2,3.1,"#345d38");
                    shrub(x-1,-9,3,2.6,"#75a83d");
                }
            }
            for (const start of [-11,4]) {
                if (beds) {
                    block(start,-6,7,12,1,1,...wood);
                    block(start+.5,-5.5,6,11,2,.2,...leaf);
                }
                for(let i=0;i<(beds?15:28);i++) {
                    const x=beds ? start+1.35+(i%3)*2.1 : start+((i*17)%11)-1;
                    const y=beds ? -4+Math.floor(i/3)*2.1 : (i*7)%23-11;
                    const z=beds?3:1.8;
                    shrub(x,y,z,1.45,"#428446");
                    shrub(x,y,z+1+i%2*.6,1.03,["#ffd457","#ffefe0","#ea5c4c","#c081df","#f59589"][i%5]);
                }
            }
        }
    }
    return canvas;
}
