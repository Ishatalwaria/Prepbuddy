"use client"

import { useState } from "react"
import { FaChevronDown, FaChevronUp } from "react-icons/fa"

// Shows who produced the score, so a keyword-based estimate is never passed off as AI feedback.
const GRADED_BY = {
  ai: { label: "AI graded", className: "bg-indigo-50 text-indigo-700", title: "Scored by the AI grader" },
  heuristic: {
    label: "Estimated",
    className: "bg-amber-50 text-amber-700",
    title: "The AI grader was unavailable, so this score is a keyword-based estimate",
  },
  rule: { label: "No answer", className: "bg-slate-100 text-slate-600", title: "No real answer was given" },
}

export default function QuestionReview({
  questionNumber,
  question,
  userAnswer,
  preferredAnswer,
  score,
  feedback,
  gradedBy,
  defaultExpanded = false,
}) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded)

  const toggleExpanded = () => {
    setIsExpanded(!isExpanded)
  }

  return (
    <div className="border border-gray-200 rounded-lg">
      <button
        onClick={toggleExpanded}
        className="w-full px-6 py-4 text-left flex justify-between items-center hover:bg-gray-50 transition-colors"
      >
        <span className="font-medium text-gray-900">
          Question {questionNumber}: {question}
        </span>
        {isExpanded ? (
          <FaChevronUp className="w-4 h-4 text-gray-500" />
        ) : (
          <FaChevronDown className="w-4 h-4 text-gray-500" />
        )}
      </button>

      {isExpanded && (
        <div className="px-6 pb-6 space-y-4 border-t border-gray-100">
          {userAnswer && (
            <div>
              <h5 className="font-medium text-gray-900 mb-2">Your Answer:</h5>
              <p className="text-sm text-gray-600 leading-relaxed">{userAnswer}</p>
            </div>
          )}

          {preferredAnswer && (
            <div>
              <h5 className="font-medium text-gray-900 mb-2">Preferred Answer:</h5>
              <p className="text-sm text-gray-600 leading-relaxed">{preferredAnswer}</p>
            </div>
          )}

          {/* A score of 0 is a real score, so check for null rather than truthiness. */}
          {score != null && (
              <div>
                <span className="font-medium text-gray-900">Score: </span>
                <span className={`text-sm font-bold ${score >= 70 ? "text-green-600" : score >= 40 ? "text-yellow-600" : "text-red-600"}`}>{score}/100</span>
                {GRADED_BY[gradedBy] && (
                  <span
                    className={`ml-3 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${GRADED_BY[gradedBy].className}`}
                    title={GRADED_BY[gradedBy].title}
                  >
                    {GRADED_BY[gradedBy].label}
                  </span>
                )}
              </div>
          )}

          {feedback && (
            <div>
              <h5 className="font-medium text-gray-900 mb-2">Feedback:</h5>
              <p className="text-sm text-gray-600 leading-relaxed">{feedback}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
