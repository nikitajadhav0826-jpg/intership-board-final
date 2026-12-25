# Same requests with curl (macOS/Linux/Git Bash). On Windows PowerShell use curl.exe and escape the quotes.
curl -s http://localhost:4000/api/internships | head -c 400
curl -s "http://localhost:4000/api/internships?domain=UI%2FUX&pageSize=5"
curl -s -i http://localhost:4000/api/internships/INT-999
curl -s -i -X POST http://localhost:4000/api/internships -H "content-type: application/json" \
  -d '{"id":"INT-301","title":"Mobile Developer Intern","domain":"Full Stack Development","mode":"Remote","location":"India","skills":["Flutter"],"openings":2,"duration_weeks":8,"apply_by":"2027-02-15"}'
curl -s -i -X PATCH http://localhost:4000/api/internships/INT-301 -H "content-type: application/json" -d '{"openings":3}'
curl -s -i -X DELETE http://localhost:4000/api/internships/INT-301
