import { useEffect, useState } from "react";
import "../TeacherPanel.css";
import { fetchTeacherApi } from "../teacherApi.js";

export default function TeacherSchedule(){
 const [schedule,setSchedule]=useState([]);const [today,setToday]=useState([]);const [error,setError]=useState("");const [loading,setLoading]=useState(true);
 useEffect(()=>{const c=new AbortController();Promise.all([fetchTeacherApi("/teacher/schedule/",{signal:c.signal},"Unable to load schedule"),fetchTeacherApi("/teacher/schedule/today/",{signal:c.signal},"Unable to load today's schedule")]).then(([ad,bd])=>{setSchedule(ad.schedule||[]);setToday(bd.schedule||[])}).catch(e=>{if(e.name!=="AbortError")setError(e.message)}).finally(()=>{if(!c.signal.aborted)setLoading(false)});return()=>c.abort()},[]);
 if(loading)return <div className="teacher-empty">Loading schedule...</div>;
 if(error)return <div className="teacher-error">{error}</div>;
 return <div className="teacher-page"><div className="teacher-header"><div><h1>Class Routine</h1><p>Weekly schedule for your assigned courses</p></div></div><div className="teacher-grid" style={{gridTemplateColumns:"1fr 2fr"}}><div className="teacher-card"><h3>Today</h3>{today.length?today.map(s=><p key={s.id}><strong>{s.start_time}-{s.end_time}</strong><br/>{s.course_code} · {s.room}</p>):<p>No classes today.</p>}</div><div className="teacher-card"><h3>Weekly Schedule</h3>{schedule.length?<div className="teacher-table-wrap"><table className="teacher-table"><thead><tr><th>Day</th><th>Course</th><th>Time</th><th>Room</th></tr></thead><tbody>{schedule.map(s=><tr key={s.id}><td>{s.day}</td><td>{s.course_code}<br/><small>{s.course_title}</small></td><td>{s.start_time}-{s.end_time}</td><td>{s.room}</td></tr>)}</tbody></table></div>:<p>No classes are scheduled.</p>}</div></div></div>;
}
