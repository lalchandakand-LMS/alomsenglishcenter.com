  addGuardianReport: (payload: {
    guardianEmail: string;
    studentEmail: string;
    reportPeriod?: string;
    summaryNote?: string;
  }) =>
    request<{ id: string }>('/api/admin/guardian-reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateGuardianReport: (id: string, payload: {
    guardianEmail: string;
    studentEmail: string;
    reportPeriod?: string;
    summaryNote?: string;
  }) =>
    request<{ id: string }>(`/api/admin/guardian-reports/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteGuardianReport: (id: string) =>
    request<{ deleted: string }>(`/api/admin/guardian-reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
