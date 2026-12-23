window.housekeepingScheduleAdmin = {
    renderForm() {
        return window.housekeepingScheduleShared.render('admin');
    },

    async save() {
        return window.housekeepingScheduleShared.save();
    }
};
