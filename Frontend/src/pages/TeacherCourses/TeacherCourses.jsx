import { useEffect, useState } from "react";
import "../TeacherPanel.css";

export default function TeacherCourses() {
  const [courses,setCourses]=useState([]); const [error,setError]=useState(""); const [loading,setLoading]=useState(true); const [retry,setRetry]=useState(0);
  useEffect(()=>{const c=new AbortController();(async()=>{setLoading(true);setError("");try{const r=await fetch("/teacher/courses/",{credentials:"include",signal:c.signal});const d=await r.json();if(!r.ok)throw new Error(d.error||"Unable to load courses");setCourses(d.courses||[]);}catch(e){if(e.name!=="AbortError")setError(e.message);}finally{if(!c.signal.aborted)setLoading(false)}})();return()=>c.abort()},[retry]);
  if(loading)return <div className="teacher-empty">Loading courses...</div>;
  if(error)return <div className="teacher-error">{error}<br/><button className="teacher-button" onClick={()=>setRetry(v=>v+1)}>Retry</button></div>;
  return <div className="teacher-page"><div className="teacher-header"><div><h1>My Courses</h1><p>Courses assigned to you</p></div></div>{courses.length?<div className="teacher-grid">{courses.map(c=><div className="teacher-card" key={c.id}><h3>{c.course_code}</h3><strong style={{fontSize:"18px"}}>{c.title}</strong><p>{c.department} · Sem {c.semester} · {c.credits} credits</p><p>{c.description||"No description."}</p><p>Students: {c.enrolled_students}</p><p>Attendance: {c.attendance_percentage==null?"Unavailable":`${c.attendance_percentage}%`}</p><p>Average: {c.average_score==null?"Unavailable":`${c.average_score}%`} · Results: {c.total_result_count}</p></div>)}</div>:<div className="teacher-empty">No courses are assigned to you.</div>}</div>;
}
