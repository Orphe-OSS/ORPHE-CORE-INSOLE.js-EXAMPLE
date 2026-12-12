import { createSkeleton } from './skeleton.js';
import { controller } from './_controller.js';
import { label, option, optionsFor, MeshBuilder, meshFrom, measure, disposer } from './_shared.js';
export const descriptor = {
  id:'character-mascot', kind:'character', name:label('モーション・ループ','Motion loop'),
  summary:label('靴から動きの輪が立ち上がる、抽象的な応援キャラクターです。','An original abstract loop of motion rising from a pair of shoes.'),
  tags:['mascot','abstract','event'],options:[
    option('primary','輪の色','Loop color','color','#22cde8'),option('accent','差し色','Accent color','color','#b6ff3c'),
    option('shoes','靴の色','Shoe color','color','#f4f7ff'),option('height','大きさ','Scale','range',1,{min:.7,max:1.3,step:.05}),
    option('seed','シード値','Seed','seed',1),
  ],
  create(THREE,input={}){
    const o=optionsFor(descriptor,input),rig=createSkeleton(THREE,1.5),object=new THREE.Group();object.name=descriptor.id;object.add(rig.anchors.hips);object.updateMatrixWorld(true);
    const b=new MeshBuilder(THREE,rig),glow=new MeshBuilder(THREE,rig);
    // An open loop, a moving dash, and shoes: no animal or borrowed silhouette.
    b.add(new THREE.TorusGeometry(.29,.085,7,26),'spine',o.primary,[0,-.02,0],[1,1.35,.75],[0,0,-.2]);
    glow.add(new THREE.TorusGeometry(.29,.025,5,16,Math.PI*.65),'spine',o.accent,[0,-.02,.065],[1,1.35,1],[0,0,.8]);
    b.ball('head',o.accent,[.18,-.08,0],[.09,.04,.07]);
    for(const side of ['L','R']){
      const sign=side==='L'?1:-1;
      b.tube('hip'+side,o.primary,[0,-.34,0],.038,.032,.14);
      b.tube('knee'+side,o.primary,[0,-.2,0],.032,.029,.4);
      b.ball('foot'+side,o.shoes,[0,-.015,.09],[.12,.075,.21]);
      b.box('foot'+side,o.accent,[0,-.071,.09],[.20,.034,.36]);
      for(let i=0;i<3;i++)b.box('foot'+side,'#132543',[0,.042-i*.006,.06+i*.04],[.09,.01,.012]);
      b.tube('shoulder'+side,o.primary,[0,-.12,0],.03,.025,.24);
      b.tube('elbow'+side,o.primary,[0,-.12,0],.025,.02,.24);
      b.ball('hand'+side,o.accent,[0,-.035,0],[.07,.08,.035]);
      b.ball('chest','#132543',[sign*.09,.08,.069],[.024,.04,.02]);
    }
    object.add(meshFrom(THREE,b,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.65}),rig));
    object.add(meshFrom(THREE,glow,new THREE.MeshStandardMaterial({vertexColors:true,emissive:o.accent,emissiveIntensity:.35}),rig));
    const control=controller(THREE,object,rig,['idle','bounce','cheer','dance']);object.scale.setScalar(.70*o.height);const free=disposer(object,rig.skeleton);
    return {object,...control,anchors:rig.anchors,bounds:{radius:1*o.height,height:1.25*o.height},stats:measure(object),dispose(){control.stop();free();}};
  },
};
export default descriptor;
