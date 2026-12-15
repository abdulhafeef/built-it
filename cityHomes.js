// Original housing sprites, drawn once at 5× for the same cropped-sheet pipeline as the catalog.
function cityHome(floors) {
    const row = floors === 3;
    const canvas = document.createElement("canvas");
    const width = 54, height = row ? 45 : 65;
    canvas.width = width*5;
    canvas.height = height*5;
    const ctx = canvas.getContext("2d");
    ctx.scale(5,5);
    ctx.translate(27,height-16);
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
            const door = !i && (j===1||j===2);
            const bottom = z+(door ? .2 : 1.5);
            block(x,8,3.35,.28,bottom,door?4.9:3.45,...trim);
            block(x+.24,8.28,2.87,.08,bottom+.25,door?4.4:2.96,...teal);
            block(x+.4,8.37,1.13,.03,bottom+.58,2.25,(i+j)%5 ? "#749198":"#ffcd77","#31424b","#e5dfcf");
            if (i && (j===0 || j===3)) {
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
    block(-5,8,9.45,2.8,6.1,.6,...teal);
    block(-11.7,-8.7,23.4,17.4,roof,1,...trim);
    block(-10.8,-7.8,21.6,15.6,roof+1,.15,"#585958","#394548","#696968");
    block(-7,-5,6,5,roof+1,2.4,...stone);
    for(let i=0;i<3;i++) block(1+i*2,-5,1.85,5,roof+1,.55,...teal);
    for (let j=0;j<12;j++) {
        const x=j<6 ? -11+j : j;
        block(x,10,1.32,1.8,.7,1.2+j%3*.31,"#476639","#354a2e",j%2?"#86a040":"#6d8d45");
    }
    return canvas;
}
