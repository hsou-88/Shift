document.addEventListener("DOMContentLoaded", async () => {
  const $ = s => document.querySelector(s);
  const grid = $("#vacant-rooms-grid"), save = $("#save-vacant-rooms"), preview = $("#preview-assignments"), confirm = $("#confirm-assignments");
  const output = $("#assignment-preview"), message = $("#assignment-message"), vacancyMessage = $("#vacancy-message");
  let plan = null, ready = false, dirty = false, busy = false;
  const sync = () => { save.disabled = !ready || busy; preview.disabled = !ready || dirty || busy; confirm.disabled = !plan || !plan.assignments.length || dirty || busy; };
  const invalidate = () => { plan = null; output.textContent = ""; sync(); };
  async function api(path, options = {}) {
    const response = await fetch(path,{...options,credentials:"same-origin",headers:{"Content-Type":"application/json"}});
    const data = await response.json();
    if (response.status === 401) location.replace("/admin-login.html");
    if (!response.ok) throw Error(data.error || "Request failed.");
    return data;
  }
  sync();
  try {
    const state = await api("/api/state");
    for(let n=301;n<=332;n++) {
      const label=document.createElement("label"), input=document.createElement("input");
      input.type="checkbox"; input.value=String(n); input.checked=state.vacantRooms.includes(String(n));
      label.className="admin-room-status-card"; label.append(input,document.createTextNode(" Room "+n));
      input.addEventListener("change",()=>{dirty=true;invalidate();});
      grid.append(label);
    }
    ready=true;sync();
  } catch(e) {vacancyMessage.textContent=e.message;}
  save.addEventListener("click",async()=>{
    busy=true;invalidate();
    try {
      const vacantRooms=Array.from(grid.querySelectorAll("input:checked"),i=>i.value);
      await api("/api/admin/rooms",{method:"PUT",body:JSON.stringify({vacantRooms})});
      dirty=false;vacancyMessage.textContent="Vacant rooms saved. Existing bookings preserved.";
      document.dispatchEvent(new Event("shift-state-changed"));
    } catch(e){vacancyMessage.textContent=e.message;}
    finally{busy=false;sync();}
  });
  $("#settings-form").addEventListener("change",invalidate);
  $("#settings-form").addEventListener("submit",invalidate);
  preview.addEventListener("click",async()=>{
    busy=true;invalidate();message.textContent="";
    try {
      plan=await api("/api/admin/assignments");
      output.textContent=plan.assignments.map(a=>"Room "+a.room+" → "+a.date+" ("+a.type+")").join("\n") || "No rooms can be assigned.";
      output.textContent+="\nUnassigned (no available space): "+(plan.unassigned.join(", ") || "None");
    }catch(e){message.textContent=e.message;}
    finally{busy=false;sync();}
  });
  confirm.addEventListener("click",async()=>{
    if(!plan || !window.confirm("Add "+plan.assignments.length+" assignments? Existing bookings will be preserved."))return;
    busy=true;sync();
    try{
      const result=await api("/api/admin/assignments",{method:"POST",body:JSON.stringify(plan)});
      message.textContent="Added "+result.added.length+" assignments. Unassigned: "+(result.unassigned.join(", ") || "None")+".";
      document.dispatchEvent(new Event("shift-state-changed"));
    }catch(e){message.textContent=e.message;}
    finally{busy=false;invalidate();}
  });
});
