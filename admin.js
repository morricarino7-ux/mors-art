(() => {
  const cfg=window.MORS_CONFIG||{}, ready=cfg.SUPABASE_URL?.startsWith("https://")&&cfg.SUPABASE_ANON_KEY&&!cfg.SUPABASE_ANON_KEY.includes("YOUR_");
  const db=ready?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
  const $=s=>document.querySelector(s), dialog=$("#editorDialog");
  let kind="artworks", currentUser=null;
  function esc(v=""){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function status(el,msg){$(el).textContent=msg;}
  function setMode(k,item=null){
    kind=k; $("#editorTitle").textContent=(item?"Edit ":"Add ")+(k==="artworks"?"artwork":k==="stories"?"story":"milestone");
    $("#artworkFields").hidden=k!=="artworks";$("#storyFields").hidden=k!=="stories";$("#awardFields").hidden=k!=="awards";
    const f=$("#editorForm"); f.reset(); f.elements.id.value=item?.id||""; f.elements.title.value=item?.title||"";
    f.elements.published.checked=item?.published??true;
    if(k==="artworks"){f.elements.category.value=item?.category||"Painting";f.elements.artwork_year.value=item?.year||"";f.elements.dimensions.value=item?.dimensions||"";f.elements.medium.value=item?.medium||"";f.elements.image_alt.value=item?.image_alt||"";f.elements.description.value=item?.description||"";}
    if(k==="stories"){f.elements.date_label.value=item?.date_label||"";f.elements.body.value=item?.body||"";}
    if(k==="awards"){f.elements.organization.value=item?.organization||"";f.elements.award_year.value=item?.year||"";f.elements.recognition.value=item?.recognition||"";f.elements.description.value=item?.description||"";}
    status("#editorStatus","");dialog.showModal();
  }
  async function upload(file){if(!file)return null;if(file.size>8*1024*1024)throw new Error("Please choose an image smaller than 8 MB.");if(!file.type.startsWith("image/"))throw new Error("Please choose an image file.");const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"");const path=`${currentUser.id}/${crypto.randomUUID()}.${ext}`;const {error}=await db.storage.from("portfolio-images").upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;return path;}
  async function list(table,target){
    const {data,error}=await db.from(table).select("*").order("created_at",{ascending:false});
    if(error){$(target).textContent="Unable to load items.";return;}
    if(!data?.length){$(target).innerHTML='<p class="muted">Nothing here yet. Add your first item.</p>';return;}
    $(target).innerHTML=data.map(x=>`<article class="admin-item"><div><strong>${esc(x.title||x.name||"Untitled")}</strong><p>${esc(table==="artworks"?[x.year,x.category,x.published?"Published":"Draft"].filter(Boolean).join(" · "):table==="stories"?(x.date_label||"Story"):[x.year,x.recognition].filter(Boolean).join(" · "))}</p></div><div class="admin-actions"><button data-edit="${esc(x.id)}">EDIT</button><button data-delete="${esc(x.id)}">DELETE</button></div></article>`).join("");
    $(target).querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>setMode(table,data.find(x=>x.id===b.dataset.edit))));
    $(target).querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Delete this item?"))return;const {error}=await db.from(table).delete().eq("id",b.dataset.delete);if(error)alert(error.message);else refresh();}));
  }
  async function refresh(){await list("artworks","#artworkAdminList");await list("stories","#storyAdminList");await list("awards","#awardAdminList");await loadInquiries();}
  async function loadInquiries(){const {data,error}=await db.from("inquiries").select("*").order("created_at",{ascending:false}).limit(100);if(error){$("#inquiryList").textContent="Unable to load messages.";return;}if(!data?.length){$("#inquiryList").innerHTML='<p class="muted">No messages yet.</p>';return;}$("#inquiryList").innerHTML=data.map(x=>`<article class="inquiry-item"><div class="inquiry-top"><strong>${esc(x.name)}</strong><a href="mailto:${encodeURIComponent(x.email)}">${esc(x.email)}</a><span>${esc(new Date(x.created_at).toLocaleString())}</span></div><h3>${esc(x.subject||"General inquiry")}</h3><p>${esc(x.message)}</p></article>`).join("");}
  async function loadProfile(){const {data}=await db.from("site_profile").select("*").eq("id",1).maybeSingle();if(data){const f=$("#profileForm");f.elements.artist_name.value=data.artist_name||"";f.elements.hero_intro.value=data.hero_intro||"";f.elements.bio.value=data.bio||"";}}
  async function checkSession(){if(!db){status("#loginStatus","First complete the Supabase setup in README.md and config.js.");$("#googleLogin").disabled=true;return;}const {data}=await db.auth.getSession();if(data.session)showDashboard(data.session.user);db.auth.onAuthStateChange((_event,session)=>{if(session)showDashboard(session.user);else showLogin();});}
  function showLogin(){$("#loginPanel").hidden=false;$("#dashboard").hidden=true;}
  async function showDashboard(user){currentUser=user;$("#loginPanel").hidden=true;$("#dashboard").hidden=false;$("#userEmail").textContent=user.email||"";await refresh();await loadProfile();}
  $("#googleLogin").addEventListener("click",async()=>{if(!db)return;const redirect=location.href.split("?")[0].split("#")[0];const {error}=await db.auth.signInWithOAuth({provider:"google",options:{redirectTo:redirect,queryParams:{access_type:"offline",prompt:"select_account"}}});if(error)status("#loginStatus",error.message);});
  $("#logoutBtn").addEventListener("click",async()=>{await db.auth.signOut();showLogin();});
  document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));document.querySelectorAll(".tab-panel").forEach(x=>x.hidden=true);b.classList.add("active");$("#panel-"+b.dataset.tab).hidden=false;}));
  $("#newArtwork").addEventListener("click",()=>setMode("artworks"));$("#newStory").addEventListener("click",()=>setMode("stories"));$("#newAward").addEventListener("click",()=>setMode("awards"));
  $("#closeDialog").addEventListener("click",()=>dialog.close());
  $("#saveItem").addEventListener("click",async()=>{
    const f=$("#editorForm"), fd=new FormData(f), id=fd.get("id");const payload={title:fd.get("title").trim(),published:fd.get("published")==="on"};
    try{
      if(kind==="artworks"){Object.assign(payload,{category:fd.get("category"),year:fd.get("artwork_year"),dimensions:fd.get("dimensions"),medium:fd.get("medium"),image_alt:fd.get("image_alt"),description:fd.get("description")});const file=f.elements.artwork_image.files[0];if(file)payload.image_path=await upload(file);}
      if(kind==="stories"){Object.assign(payload,{date_label:fd.get("date_label"),body:fd.get("body")});const file=f.elements.story_image.files[0];if(file)payload.image_path=await upload(file);}
      if(kind==="awards")Object.assign(payload,{organization:fd.get("organization"),year:fd.get("award_year"),recognition:fd.get("recognition"),description:fd.get("description")});
      const result=id?await db.from(kind).update(payload).eq("id",id):await db.from(kind).insert(payload);
      if(result.error)throw result.error;dialog.close();await refresh();
   }catch(e){
  console.error("MORS ART SAVE ERROR:", e);
  status("#editorStatus",e.message||"Unable to save. Check your setup.");
}
  });
  $("#profileForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget;const payload={id:1,artist_name:f.elements.artist_name.value,hero_intro:f.elements.hero_intro.value,bio:f.elements.bio.value};const {error}=await db.from("site_profile").upsert(payload);status("#profileStatus",error?error.message:"Profile saved.");});
  checkSession();
})();
