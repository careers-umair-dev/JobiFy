import React, { useEffect, useState } from "react";
import { ArrowLeft, Building2, Calendar, MapPin } from "lucide-react";
import { useNavigate } from "react-router-dom";
import moment from "moment";
import axiosInstance from "../../utils/axiosInstance";
import { API_PATHS } from "../../utils/apiPaths";
import Navbar from "../../components/layout/Navbar";
import StatusBadge from "../../components/Utility/StatusBadge";
import LoadingSpinner from "../../components/Utility/LoadingSpinner";
import NoResults from "../../components/Utility/NoResults";
import { useTheme } from "../../context/ThemeContext";

export default function MyApplications() {
  const { darkMode } = useTheme();
  const navigate = useNavigate();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    axiosInstance
      .get(API_PATHS.APPLICATIONS.GET_MY_APPLICATIONS)
      .then((response) => setApplications(response.data))
      .catch(() => setError("Unable to load your applications."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className={`min-h-screen ${darkMode ? "bg-gray-950" : "bg-gray-50"}`}>
      <Navbar />
      <main className="container mx-auto pt-24 px-4 pb-12">
        <div className="flex items-center justify-between mb-8">
          <div>
            <button
              onClick={() => navigate("/find-jobs")}
              className={`mb-4 flex items-center gap-2 text-sm ${darkMode ? "text-gray-300" : "text-gray-600"} hover:text-blue-600`}
            >
              <ArrowLeft className="w-4 h-4" /> Back to jobs
            </button>
            <h1 className={`text-2xl font-bold ${darkMode ? "text-white" : "text-gray-900"}`}>
              My Applications
            </h1>
          </div>
        </div>

        {loading ? (
          <LoadingSpinner color="blue" />
        ) : error ? (
          <NoResults title="Unable to load applications" text={error} />
        ) : applications.length === 0 ? (
          <NoResults title="No applications yet" text="Apply to jobs and track every update here." />
        ) : (
          <div className="grid gap-4">
            {applications.map((application) => (
              <article
                key={application._id}
                className={`rounded-xl border p-5 ${
                  darkMode ? "border-gray-800 bg-gray-900" : "border-gray-200 bg-white"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  <button
                    onClick={() => navigate(`/job/${application.job?._id}`)}
                    className="text-left"
                  >
                    <h2 className={`text-lg font-semibold ${darkMode ? "text-white" : "text-gray-900"}`}>
                      {application.job?.title || "Job unavailable"}
                    </h2>
                    <div className={`mt-2 flex flex-wrap gap-4 text-sm ${darkMode ? "text-gray-400" : "text-gray-600"}`}>
                      <span className="flex items-center gap-1"><Building2 className="w-4 h-4" /> {application.job?.company?.companyName || "Company"}</span>
                      <span className="flex items-center gap-1"><MapPin className="w-4 h-4" /> {application.job?.location || "Location not specified"}</span>
                      <span className="flex items-center gap-1"><Calendar className="w-4 h-4" /> Applied {moment(application.createdAt).format("MMM D, YYYY")}</span>
                    </div>
                  </button>
                  <StatusBadge status={application.status} />
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
