export const TEAM_PHOTO_WIDTH=960,TEAM_PHOTO_HEIGHT=360;
const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value));
export function teamPhotoCrop(width:number,height:number,zoom:number,x:number,y:number) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error("Ugyldig bildestørrelse.");
  const scale=Math.max(TEAM_PHOTO_WIDTH/width,TEAM_PHOTO_HEIGHT/height)*clamp(zoom,1,3);
  const sw=TEAM_PHOTO_WIDTH/scale,sh=TEAM_PHOTO_HEIGHT/scale;
  return {sx:Math.max(0,width-sw)*clamp(x,0,100)/100,sy:Math.max(0,height-sh)*clamp(y,0,100)/100,sw,sh};
}
export function draggedPhotoPosition(width:number,height:number,zoom:number,x:number,y:number,dx:number,dy:number,frameWidth:number,frameHeight:number) {
  const crop=teamPhotoCrop(width,height,zoom,x,y);
  return {x:width-crop.sw>0.001?clamp((crop.sx-dx*crop.sw/frameWidth)/(width-crop.sw)*100,0,100):50,
    y:height-crop.sh>0.001?clamp((crop.sy-dy*crop.sh/frameHeight)/(height-crop.sh)*100,0,100):50};
}
