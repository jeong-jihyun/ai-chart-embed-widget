import { chromium } from "playwright";
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH}), out="layout-check/", errs=[], B="http://localhost:3000";
const ok=(c,m)=>{ if(!c) errs.push(m); };
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const U={id:"11111111-1111-4111-8111-111111111111",aud:"authenticated",role:"authenticated",email:"hong@example.com",app_metadata:{provider:"email"},user_metadata:{},created_at:"2026-12-23T00:00:00Z"};
for(const [w,h] of [[390,844],[884,1104],[1440,900],[320,700]]){
 const c=await b.newContext({viewport:{width:w,height:h},hasTouch:w<1000}); const p=await c.newPage(); let rows=[], fail=false, auth="", user=U;
 const cors={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"};
 const sess=()=>({access_token:`${b64({alg:"HS256",typ:"JWT"})}.${b64({sub:user.id,exp:Math.floor(Date.now()/1e3)+3600})}.c2ln`,token_type:"bearer",expires_in:3600,expires_at:Math.floor(Date.now()/1e3)+3600,refresh_token:"r",user});
 await c.route("https://*.supabase.co/**",async r=>{const q=r.request(),u=new URL(q.url()),m=q.method(),j=(s,o)=>r.fulfill({status:s,headers:cors,contentType:"application/json",body:JSON.stringify(o)});
  if(m==="OPTIONS")return r.fulfill({status:200,headers:cors});
  if(u.pathname.endsWith("/otp"))return j(200,{});
  if(u.pathname.endsWith("/verify"))return q.postDataJSON().token==="123456"?j(200,sess()):j(403,{code:403,error_code:"otp_expired",msg:"Token has expired or is invalid"});
  if(u.pathname.endsWith("/token"))return j(200,sess()); if(u.pathname.endsWith("/logout"))return r.fulfill({status:204,headers:cors}); if(u.pathname.endsWith("/user"))return j(200,user);
  if(u.pathname.endsWith("/authorize")){auth=q.url();return r.fulfill({status:302,headers:{location:B+"/login?code=abc"}})}
  if(u.pathname.endsWith("/glance_charts")){ if(fail)return j(500,{message:"x"});
   if(m==="GET")return j(200,rows); if(m==="POST"){const x=q.postDataJSON();rows=[x,...rows.filter(y=>y.id!==x.id)];return r.fulfill({status:201,headers:cors})}
   if(m==="DELETE"){const id=u.searchParams.get("id")?.slice(3);rows=id?rows.filter(y=>y.id!==id):[];return r.fulfill({status:204,headers:cors})}}
  errs.push("모르는 요청 "+m+u.pathname);return j(404,{});});
 p.on("pageerror",e=>errs.push(w+" "+e)); p.on("console",m=>m.type()==="error"&&!/40[13]|50\d/.test(m.text())&&errs.push(w+" "+m.text().slice(0,200)));
 const shot=async n=>{await p.waitForTimeout(300);const o=await p.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);ok(o<=0,`${w} ${n} 넘침 ${o}`);await p.screenshot({path:`${out}g${w}-${n}.png`,fullPage:true})};
 const make=async s=>{await p.goto(B+"/create");await p.getByRole("button",{name:s}).click();await p.waitForTimeout(400);await p.getByRole("button",{name:"추천 차트 보기"}).click();await p.waitForURL("**/recommend");await p.getByRole("button",{name:"이 차트로 편집하기"}).click();await p.waitForURL("**/edit")};
 const save=()=>p.getByRole("button",{name:"보관함에 저장"}).click();
 // 로그인 전 저장
 await make("지역별 매장 매출");await save();await p.waitForURL("**/library");ok(await p.getByText("이 브라우저에만 저장돼요").count()===1,w+" 로그인 전 안내");await shot("1lib");
 // 메일 로그인: 틀린 번호 → 맞는 번호
 await p.goto(B+"/login");await shot("2login");await p.getByLabel("이메일").fill("hong@example.com");await p.getByRole("button",{name:"인증번호 받기"}).click();
 await p.getByLabel("인증번호").fill("000000");await p.getByText("번호가 맞지 않거나").waitFor();await shot("3code");await p.getByLabel("인증번호").fill("");await p.getByLabel("인증번호").fill("123456");await p.waitForURL("**/library");
 // 옮기기
 await p.getByRole("button",{name:"내 계정으로 옮기기"}).waitFor();ok(rows.length===0,w+" 저절로 옮김");await shot("4import");
 await p.getByRole("button",{name:"내 계정으로 옮기기"}).click();await p.getByText("차트 1개를 옮겼어요").waitFor();ok(rows.length===1&&await p.evaluate(()=>localStorage["glance.charts"])==="[]",w+" 옮기기");
 // 저장 실패 → 그대로 → 다시 저장
 await make("월별 가입·탈퇴");fail=true;await save();await p.getByText("저장하지 못했어요").waitFor();ok(await p.getByRole("heading",{name:"차트 편집"}).count()===1,w+" 실패 뒤 화면");fail=false;await save();await p.waitForURL("**/library");await p.waitForTimeout(300);ok(rows.length===2,w+" 저장 "+rows.length);
 // 다시 열어 고치면 하나 그대로
 await p.reload();await p.locator(".chart-card .open").first().click();await p.waitForURL("**/edit");await save();await p.waitForURL("**/library");await p.waitForTimeout(300);ok(rows.length===2,w+" 덮어쓰기 "+rows.length);await shot("5lib");
 // 지우기·되돌리기·지우기 실패
 await p.locator(".chart-card .icon-btn").first().click();await p.getByRole("button",{name:"되돌리기"}).waitFor();ok(rows.length===1,w+" 지우기");await p.getByRole("button",{name:"되돌리기"}).click();await p.waitForTimeout(300);ok(rows.length===2,w+" 되돌리기");
 fail=true;await p.locator(".chart-card .icon-btn").first().click();await p.getByText("지우지 못했어요").waitFor();ok(await p.locator(".chart-card").count()===2,w+" 지우기 실패");
 await p.reload();await p.getByText("차트를 불러오지 못했어요").waitFor();await shot("6fail");fail=false;await p.getByRole("button",{name:"다시 불러오기"}).click();await p.locator(".chart-card").first().waitFor();
 await p.goto(B+"/settings");await p.getByRole("button",{name:"로그아웃"}).waitFor();await shot("7set");
 await p.getByRole("button",{name:"로그아웃"}).click();await p.getByText("로그인하지 않았어요").waitFor();await p.goto(B+"/library");ok(await p.locator(".chart-card").count()===0,w+" 로그아웃 뒤 남음");
 // 만들던 표가 있으면 로그인 뒤 이어서, 소셜
 await make("월 지출 비율");await p.waitForTimeout(400);user={...U,app_metadata:{provider:"kakao"},user_metadata:{name:"홍길동"}};await p.goto(B+"/login");await p.getByRole("button",{name:"카카오로 로그인"}).click();await p.waitForURL("**/create/edit",{timeout:9000}).catch(()=>errs.push(w+" 소셜 뒤 "+p.url()));
 ok(/provider=kakao/.test(auth)&&decodeURIComponent(auth).includes("redirect_to="+B+"/login"),w+" 돌아올 주소 "+auth);
 await p.goto(B+"/settings");await p.getByText("홍길동").first().waitFor();ok(await p.getByText("카카오 로그인").count()===1,w+" 공급자");
 await p.getByRole("button",{name:/모두 지우기/}).click();await p.getByRole("button",{name:/개 지우기/}).click();await p.getByText("모두 지웠어요").waitFor();ok(rows.length===0,w+" 모두 지우기");
 await p.getByRole("button",{name:"로그아웃"}).click();await p.getByText("로그인하지 않았어요").waitFor();await p.goto(B+"/login?error=access_denied");await p.getByText("로그인을 취소했어요").waitFor();
 await p.evaluate(()=>localStorage.setItem("glance.settings",'{"theme":"dark"}'));await p.goto(B+"/login");await p.waitForTimeout(300);await shot("8dark");
 await c.close();
}
console.log("오류",errs.length);errs.forEach(e=>console.log(e));await b.close();
