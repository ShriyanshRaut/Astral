import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export function PanelDialog({label, theme, close, children, wide=false}) {
  const ref = useRef(null);
  useEffect(()=>{
    const node = ref.current;
    node.showModal();
    return ()=>node.close();
  },[]);
  return createPortal(
    <dialog ref={ref} aria-label={label} onCancel={close}
      onClick={event=>{
        if (event.target!==event.currentTarget) return;
        const {left,right,top,bottom} = event.currentTarget.getBoundingClientRect();
        if (event.clientX<left || event.clientX>right || event.clientY<top || event.clientY>bottom) close();
      }}
      className={`astral-panel desktop-dialog ${theme.background}`}
      style={{backgroundColor:theme.isCustom?"#181720":theme.bg, width:wide?"34rem":"30rem",
        backgroundImage:"radial-gradient(ellipse at top left,"+theme.gradBlob1+",transparent 72%)"}}>
      {children}
    </dialog>, document.body
  );
}
