import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const store = vi.hoisted(() => new Map<string, string>());
vi.mock("../supabase", () => ({ supabaseAdmin: { from: () => ({
  insert: async ({key,value}: {key:string;value:string}) => {
    if(store.has(key)) return {error:{code:"23505"}};
    store.set(key,value);return {error:null};
  },
  update: ({value}: {value:string}) => ({eq: (_:string,key:string) => ({
    then: (resolve: (result: { error: null }) => void) => {store.set(key,value);resolve({error:null});},
    eq: (_:string,previous:string) => ({select: () => ({maybeSingle: async () => {
      if(store.get(key)!==previous) return {data:null,error:null};
      store.set(key,value);return {data:{key},error:null};
    }})}),
  })}),
  select: () => ({eq: (_:string,key:string) => ({single: async () => ({data:{value:store.get(key)},error:null})}),like: () => ({limit: async () => ({data:[...store].map(([key,value])=>({key,value})),error:null})})}),
})} }));
import { contentBufferInput, postContentToBufferNetwork, newsBufferInput, newsBufferKey, postNewsToBufferNetwork, syncBufferNews } from "../buffer-news";
const opts={sourceId:"news:stable-id",type:"news" as const,slug:"item",title:"عنوان الخبر",excerpt:"ملخص الخبر",facebook_image:"https://media.albaalaagh.com/square.png"};
const fetcher=vi.fn();
beforeEach(()=>{store.clear();fetcher.mockReset();vi.stubEnv("BUFFER_TIKTOK_API","test-key");vi.stubEnv("BUFFER_X_CHANNEL_ID","x-channel");vi.stubEnv("BUFFER_LINKEDIN_CHANNEL_ID","li-channel");vi.stubGlobal("fetch",fetcher);});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
function respond(status="sent") {fetcher.mockImplementation(async (_url,init) => {
 const body=JSON.parse(init.body);const input=body.variables.input;
 const post={id:"post-"+input.channelId,channelId:input.channelId,status,externalLink:status==="sent"?"https://example.com/post":null};
 return {ok:true,json:async()=>({data:{createPost:{__typename:"PostActionSuccess",post}}})};
});}
describe("Buffer news publication",()=>{
 it("keeps complete links, square image and hashtags within X/LinkedIn limits",()=>{
  for(const network of ["twitter","linkedin"] as const){const input=newsBufferInput({...opts,title:"عنوان طويل ".repeat(100),excerpt:"ملخص طويل ".repeat(1000)},network,"target");expect([...input.text].length).toBeLessThanOrEqual(network==="twitter"?280:3000);expect(input.text).toContain("https://www.albaalaagh.com/taqrir/item");expect(input.text).toContain("#البلاغ #تونس");expect(input.assets).toEqual([{image:{url:opts.facebook_image}}]);expect(input.mode).toBe("shareNow");}
 });
 it.each(["twitter","linkedin"] as const)("normalizes hosting configuration whitespace for %s before posting",async(network)=>{vi.stubEnv("BUFFER_TIKTOK_API","test-key\n");vi.stubEnv("BUFFER_X_CHANNEL_ID","x-channel\n");vi.stubEnv("BUFFER_LINKEDIN_CHANNEL_ID","li-channel\n");respond();await postNewsToBufferNetwork(opts,network);const [,request]=fetcher.mock.calls[0];expect(request.headers.Authorization).toBe("Bearer test-key");expect(JSON.parse(request.body).variables.input.channelId).toBe(network==="twitter"?"x-channel":"li-channel");expect(JSON.parse([...store.values()][0]).channelId).toBe(network==="twitter"?"x-channel":"li-channel");});
 it("shares the news link when the optional square asset is missing",()=>{
  const input=newsBufferInput({...opts,facebook_image:null,image:"https://media.albaalaagh.com/landscape.jpg"},"twitter","target");
  expect(input.text).toContain("https://www.albaalaagh.com/taqrir/item");
  expect(input).not.toHaveProperty("assets");
 });
 it("claims a source atomically across concurrent calls and prevents duplicate submissions",async()=>{respond();await Promise.allSettled([postNewsToBufferNetwork(opts,"twitter"),postNewsToBufferNetwork(opts,"twitter")]);expect(fetcher).toHaveBeenCalledTimes(1);await postNewsToBufferNetwork({...opts,slug:"new-slug"},"twitter");expect(fetcher).toHaveBeenCalledTimes(1);expect(JSON.parse([...store.values()][0]).state).toBe("sent");});
 it("does not resubmit after an unknown network outcome",async()=>{fetcher.mockRejectedValueOnce(new Error("timeout"));await expect(postNewsToBufferNetwork(opts,"twitter")).rejects.toThrow("timeout");await expect(postNewsToBufferNetwork(opts,"twitter")).rejects.toThrow("unknown previous outcome");expect(fetcher).toHaveBeenCalledTimes(1);});
 it("keeps X and LinkedIn delivery independent",async()=>{respond();await postNewsToBufferNetwork(opts,"twitter");await postNewsToBufferNetwork(opts,"linkedin");expect(fetcher).toHaveBeenCalledTimes(2);expect(store.size).toBe(2);});
 it("records a confirmed rate-limit refusal and honors Retry-After on explicit retry",async()=>{
  fetcher.mockResolvedValueOnce({ok:false,status:429,headers:new Headers({"retry-after":"600"})});
  await expect(postNewsToBufferNetwork(opts,"linkedin")).rejects.toMatchObject({state:"rate_limited"});
  const receipt=JSON.parse([...store.values()][0]);
  expect(receipt.state).toBe("rate_limited");
  expect(Date.parse(receipt.retryAt)).toBeGreaterThan(Date.now());
  await expect(postContentToBufferNetwork(opts,"linkedin",new Date().toISOString())).rejects.toMatchObject({state:"rate_limited"});
  expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it("only reads pending post IDs during delivery reconciliation",async()=>{respond("sending");await postNewsToBufferNetwork(opts,"linkedin");fetcher.mockResolvedValueOnce({ok:true,json:async()=>({data:{post:{id:"post-li-channel",channelId:"li-channel",status:"sent",externalLink:"https://linkedin.com/post"}}})});expect(await syncBufferNews()).toEqual({checked:1});expect(JSON.parse([...store.values()][0]).state).toBe("sent");expect(await syncBufferNews()).toEqual({checked:0});expect(fetcher).toHaveBeenCalledTimes(2);});
 it("uses stable source IDs rather than a newly generated slug for duplicate detection",()=>{expect(newsBufferKey(opts,"twitter","x")).toBe(newsBufferKey({...opts,slug:"changed"},"twitter","x"));});
});

describe("explicit admin retry",()=>{
 const since = new Date(Date.now() - 3600000).toISOString();
 const key = newsBufferKey(opts,"twitter","x-channel");
 const seed = (state="unknown") => store.set(key,JSON.stringify({
  network:"twitter",channelId:"x-channel",sourceUrl:"https://www.albaalaagh.com/taqrir/item",state,updatedAt:since,
 }));
 const answer = (data: unknown) => ({ok:true,json:async()=>({data})});
 const channel = () => fetcher.mockResolvedValueOnce(answer({channel:{id:"x-channel",service:"twitter",organizationId:"org"}}));
 const history = (nodes: object[],hasNextPage=false,endCursor:null|string=null) => fetcher
  .mockResolvedValueOnce(answer({posts:{edges:nodes.map(node=>({node})),pageInfo:{hasNextPage,endCursor}}}));
 const mutations = () => fetcher.mock.calls.filter(([,init])=>JSON.parse(init.body).query.includes("createPost"));

 it("finds an existing Buffer delivery on a later history page instead of recreating it",async()=>{
  seed();
  channel();
  history([],true,"next");
  history([{id:"already-posted",channelId:"x-channel",status:"sent",externalLink:"https://x.com/albaalaagh/status/1",
    text:"عنوان الخبر\nhttps://www.albaalaagh.com/taqrir/item"}]);
  const receipt=await postContentToBufferNetwork(opts,"twitter",since);
  expect(receipt.post?.id).toBe("already-posted");
  expect(mutations()).toHaveLength(0);
  expect(JSON.parse(store.get(key)!).state).toBe("sent");
 });
 it("creates one missing post after a complete history check across concurrent retry clicks",async()=>{
  seed();
  channel();
  history([]);
  respond();
  await Promise.allSettled([postContentToBufferNetwork(opts,"twitter",since),postContentToBufferNetwork(opts,"twitter",since)]);
  expect(mutations()).toHaveLength(1);
  expect(JSON.parse(store.get(key)!).state).toBe("sent");
 });
 it("does not create a post when the earlier outcome cannot be reconciled",async()=>{
  const previous=seed().get(key);
  channel();
  history([],true,null);
  await expect(postContentToBufferNetwork(opts,"twitter",since)).rejects.toMatchObject({state:"needs_review"});
  expect(mutations()).toHaveLength(0);
  expect(store.get(key)).toBe(previous);
 });
});


describe("Buffer editorial publication",()=>{
 it.each([['article','articles'],['report','reports'],['programme','from-programmes']] as const)("shares %s with its landscape cover and correct canonical path",(type,section)=>{const input=contentBufferInput({...opts,type,facebook_image:null,image:"https://media.albaalaagh.com/landscape.jpg"},"twitter","x-channel");expect(input.text).toContain(`https://www.albaalaagh.com/${section}/item`);expect(input.assets).toEqual([{image:{url:"https://media.albaalaagh.com/landscape.jpg"}}]);});
 it("deduplicates editorial delivery by stable article ID across slug changes",async()=>{respond();const article={...opts,type:"programme" as const,sourceId:"article:stable"};await postContentToBufferNetwork(article,"linkedin");await postContentToBufferNetwork({...article,slug:"renamed"},"linkedin");expect(fetcher).toHaveBeenCalledTimes(1);});
});
