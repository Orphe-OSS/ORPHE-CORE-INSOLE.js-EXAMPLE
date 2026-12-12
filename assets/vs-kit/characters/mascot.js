import { createLegacySkeleton as createSkeleton, legacyMeasurements as measurements } from './skeleton.js';
import { controller } from './_controller.js';
import { label, option, optionsFor, MeshBuilder, meshFrom, measure, disposer, rimMaterial, contactShadow } from './_shared.js';
export const descriptor = {
  id:'character-mascot',kind:'character',rig:'full',name:label('モーション・ループ','Motion loop'),
  summary:label('光る顔と大きな靴を持つ、輪の形の応援役です。','An original cheerful motion loop with a luminous face and oversized trainers.'),
  tags:['mascot','abstract','event'],options:[
    option('primary','輪の色','Loop color','color','#22e3ff'),option('accent','差し色','Accent color','color','#b6ff3c'),
    option('shoes','靴の色','Shoe color','color','#dce9e8'),option('height','大きさ','Scale','range',1,{min:.7,max:1.3,step:.05}),
    option('seed','シード値','Seed','seed',1),
  ],
  create(THREE,input={}){
    const o=optionsFor(descriptor,input),rig=createSkeleton(THREE,1.48),object=new THREE.Group();object.name=descriptor.id;object.add(rig.anchors.hips);object.updateMatrixWorld(true);
    const b=new MeshBuilder(THREE,rig),glow=new MeshBuilder(THREE,rig),dark=new MeshBuilder(THREE,rig);
    // An open running loop gives the silhouette its identity even when the face is tiny.
    b.add(new THREE.TorusGeometry(.285,.105,10,28),'spine',o.primary,[0,.015,0],[1,1.18,.82],[0,0,-.12]);
    glow.add(new THREE.TorusGeometry(.289,.025,5,24,Math.PI*1.2),'spine',o.accent,[0,.015,.086],[1,1.18,1],[0,0,-.12]);
    dark.ball('head','#183047',[0,-.174,.077],[.202,.088,.069],2);
    for(const sign of [-1,1]){
      glow.ball('head',o.accent,[sign*.072,-.163,.141],[.027,.036,.012]);
      glow.ball('head','#dbeae7',[sign*.077,-.153,.152],[.009,.011,.004],0);
      b.ball('head',o.primary,[sign*.19,-.17,.064],[.037,.05,.039],1);
    }
    glow.add(new THREE.TorusGeometry(.031,.006,4,12,Math.PI),'head',o.accent,[0,-.191,.147],[1,.55,1],[0,0,Math.PI]);
    for(const side of ['L','R']){
      const sign=side==='L'?1:-1,hip='hip'+side,knee='knee'+side,foot='foot'+side,shoulder='shoulder'+side,elbow='elbow'+side,hand='hand'+side;
      b.loft(hip,o.primary,[[.02,.057,.064],[-.10,.07,.065],[-measurements.thigh,.045,.047]]);
      b.loft(knee,o.primary,[[.03,.045,.047],[-.10,.062,.06],[-measurements.shin,.037,.038]]);
      b.ball(foot,o.shoes,[0,-.022,.085],[.115,.075,.203],1);
      dark.loft(foot,'#183047',[[-.088,.10,.175],[-.06,.115,.18]],[0,0,.085]);
      b.box(foot,o.accent,[0,-.032,.258],[.15,.028,.014]);
      for(let i=0;i<3;i++)b.box(foot,'#183047',[0,.035-i*.006,.035+i*.04],[.09,.009,.011]);
      b.loft(shoulder,o.primary,[[.038,.03,.04],[0,.06,.06],[-.14,.053,.051],[-measurements.upperArm,.042,.044]]);
      b.loft(elbow,o.primary,[[.025,.043,.043],[-.10,.052,.049],[-measurements.forearm,.036,.037]]);
      b.loft(hand,o.accent,[[.018,.035,.04],[-.02,.068,.055],[-.08,.064,.047],[-.11,.031,.03]]);
      b.ball(hand,o.accent,[-sign*.06,-.035,.019],[.025,.038,.03],0);
      dark.loft(hand,'#183047',[[.014,.041,.045],[-.007,.043,.046]]);
    }
    object.add(meshFrom(THREE,b,rimMaterial(THREE,{vertexColors:true,roughness:.44,metalness:.04}),rig));
    object.add(meshFrom(THREE,dark,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.18}),rig));
    object.add(meshFrom(THREE,glow,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}),rig));
    object.add(contactShadow(THREE,.60));
    const control=controller(THREE,object,rig,['idle','bounce','cheer','dance']);object.scale.setScalar(.78*o.height);const free=disposer(object,rig.skeleton);
    return {object,...control,anchors:rig.anchors,bounds:{radius:1*o.height,height:1.40*o.height},stats:measure(object),dispose(){control.stop();free();}};
  },
};
export default descriptor;
