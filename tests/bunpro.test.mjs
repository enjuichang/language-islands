import test from "node:test";
import assert from "node:assert/strict";
import {checkAccess} from "../scripts/bunpro-check.mjs";

const overview={vocab:{beginner:4,adept:2,seasoned:0,expert:0,master:1}};
test("the read-only access probe returns aggregate coverage for one sample page", async()=>{
  const paths=[];
  const fetcher=async(url,options)=>{
    paths.push(url);
    assert.equal(url.origin,"https://api.bunpro.jp");
    assert.equal(options.method,"GET");assert.equal(options.redirect,"error");
    assert.equal(options.headers.Authorization,"Bearer test-only");
    return Response.json(paths.length===1?overview:{
      pagy:{page:1,pages:1},reviews:{data:[
        {attributes:{reviewable_type:"Vocab",reviewable_id:101,started_studying_at:"2023-05-05"}},
        {attributes:{reviewable_type:"Vocab",reviewable_id:101}},
        {attributes:{reviewable_type:"GrammarPoint",reviewable_id:106}},
      ]},
    });
  };
  const report=await checkAccess("test-only",fetcher);
  assert.equal(paths.length,2);assert.equal(report.stage,"master");assert.equal(report.uniqueVocabularyIds,1);
  assert.equal(report.hasStudyTimestamp,true);assert.equal(report.scope,"First page only");
  assert.ok(!JSON.stringify(report).includes("test-only"));
});
test("shape or permission errors stop the probe without exposing response bodies",async()=>{
  await assert.rejects(checkAccess("dummy",async()=>Response.json({})),/shape/);
  await assert.rejects(checkAccess("dummy",async()=>new Response("private server text",{status:403})),/^Error: Bunpro returned HTTP 403\. Check the access method and permissions\.$/);
});

test("the account settings key authenticates both reads and stays out of URLs and reports", async()=>{
  const urls = [];
  const token = "synthetic-settings-key";
  const fetcher = async (url, options) => {
    urls.push(url);
    assert.equal(url.origin, "https://api.bunpro.jp");
    assert.equal(url.searchParams.get("dangerously_authenticate_using_api_token"), "true");
    assert.ok(!url.href.includes(token));
    assert.equal(options.headers.Authorization, 'Token token="synthetic-settings-key"');
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    return Response.json(urls.length === 1 ? overview : {
      pagy: {page:1, pages:1}, reviews: {data:[]}
    });
  };
  const report = await checkAccess(token, fetcher, {settingsToken:true});
  assert.equal(urls.length, 2);
  assert.equal(urls[1].searchParams.get("reviewable_type"), "Vocab");
  assert.ok(!JSON.stringify(report).includes(token));
});
