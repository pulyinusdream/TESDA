window.housekeepingScheduleUser = {
    renderForm() {
        return window.housekeepingScheduleShared.render('user');
    },

    async save() {
        return window.housekeepingScheduleShared.save();
    }
};
