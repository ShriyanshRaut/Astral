import { Component } from "react";

export class StartupBoundary extends Component {
  state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  render() {
    return this.state.failed ? <main className="grid min-h-screen place-items-center bg-[#1a1208] text-amber-50">
      <div role="alert" className="max-w-md p-8">
        <h1 className="text-2xl font-bold">Astral couldn’t open this view</h1>
        <p className="mt-3">Reload to try again. If this keeps happening, check your connection and blocked site resources.</p>
        <button className="rounded-xl bg-amber-300 text-black mt-5 px-5 py-3" onClick={()=>window.location.reload()}>Reload Astral</button>
      </div>
    </main> : this.props.children;
  }
}
